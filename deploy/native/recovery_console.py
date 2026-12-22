#!/usr/bin/env python3
"""Short-lived host operator console for the default native installation."""
import fcntl
import hashlib
import hmac
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
from pathlib import Path, PurePosixPath
import re
import secrets
import stat
import subprocess
import tarfile
import time
import urllib.request

HERE = Path(__file__).resolve().parent
ENV = Path('/etc/openestate/openestate.env')
UPLOADS = Path('/var/lib/openestate/uploads')
VAULT = Path('/var/backups/openestate-console')
CURRENT = Path('/opt/openestate/current')
DATABASE = 'openestate'
SUPPORTED_VERSIONS = {'0.10.0', '0.10.1', '0.10.2'}
PARTS = ('db.sql', 'uploads.tar.gz', 'openestate.env')
STAMP = re.compile(r'[0-9]{8}-[0-9]{6}')
SERVICE = 'openestate-api'
CLEAN_ENV = {'PATH': '/usr/sbin:/usr/bin:/sbin:/bin', 'LANG': 'C.UTF-8'}


def require(ok):
    if not ok:
        raise ValueError('Unsupported installation or invalid backup')


def private(path, directory=False):
    info = path.lstat()
    require(info.st_uid == os.geteuid() and not info.st_mode & 0o077)
    if directory:
        require(stat.S_ISDIR(info.st_mode))
    else:
        require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_size > 0)


def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as source:
        for block in iter(lambda: source.read(1024 * 1024), b''):
            h.update(block)
    return h.hexdigest()


def command(*argv, answer=b''):
    # Fixed argument vectors only. No script output or credentials reach the browser.
    result = subprocess.run(argv, input=answer, stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL, env=CLEAN_ENV, check=True)
    return result.stdout.decode()


def scope():
    # Support the stock single-host layout only. The restore script uses local
    # postgres peer auth and derives the database name from the application URL.
    info = ENV.lstat()
    require(stat.S_ISREG(info.st_mode) and info.st_uid == os.geteuid() and not info.st_mode & 0o027)
    require(UPLOADS.is_dir() and UPLOADS.resolve() == UPLOADS)
    lines = ENV.read_text().splitlines()
    # These files are also sourced by the native scripts. Support only the
    # installer-generated, unquoted, single-assignment format.
    allowed = {line.partition('=')[0] for line in
               (HERE / 'openestate.env.example').read_text().splitlines()
               if re.match(r'^[A-Z][A-Z0-9_]*=', line)}
    allowed.add('ADMIN_EMAIL_CHANGE_USER_ID')
    keys = set()
    for line in lines:
        if not line.strip() or line.lstrip().startswith('#'):
            continue
        require(re.fullmatch(r'[A-Z][A-Z0-9_]*=[A-Za-z0-9_.,:/@%+=-]*', line))
        key = line.partition('=')[0]
        require(key in allowed and key not in keys)
        keys.add(key)
    require({'PAN_ENCRYPTION_KEY', 'TOTP_ENCRYPTION_KEY', 'PLUGIN_SECRET_ENCRYPTION_KEYS'} <= keys)
    require('PORT=3000' in lines and 'REDIS_URL=redis://localhost:6379' in lines)
    for name, role in [('DATABASE_URL', 'openestate_app'), ('DATABASE_URL_SYSTEM', 'openestate_system')]:
        entries = [line for line in lines if line.startswith(name + '=')]
        require(len(entries) == 1 and re.fullmatch(
            name + r'=postgresql://' + role + r':[A-Za-z0-9_-]+@localhost:5432/' + DATABASE, entries[0]))
    require([s for s in lines if s.startswith('UPLOADS_DIR=')] == ['UPLOADS_DIR=' + str(UPLOADS)])
    release = CURRENT.resolve(strict=True)
    version = json.loads((release / 'api/package.json').read_text())['version']
    require(version in SUPPORTED_VERSIONS)
    return dict(database=DATABASE, version=version, release=release.name, config=digest(ENV))


def validate_archive(path):
    # The native restore extracts this archive as root. Reject links, devices,
    # traversal and content outside the one expected uploads directory.
    with tarfile.open(path, 'r:gz') as archive:
        seen = False
        for item in archive:
            parts = PurePosixPath(item.name).parts
            require(parts and parts[0] == 'uploads' and '..' not in parts)
            require(item.isdir() or item.isfile())
            if len(parts) == 1:
                require(item.isdir())
                seen = True
        require(seen)


class Recovery:
    def __init__(self):
        self.scope = scope()
        VAULT.mkdir(mode=0o700, exist_ok=True)
        require(VAULT.resolve() == VAULT)
        private(VAULT, True)
        self.lock = (VAULT / '.lock').open('a')
        fcntl.flock(self.lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        key = VAULT / '.signing-key'
        if not key.exists():
            with key.open('xb') as output:
                output.write(secrets.token_bytes(32))
        private(key)
        self.key = key.read_bytes()
        require(len(self.key) == 32)

    def signature(self, folder):
        private(folder, True)
        for name in PARTS:
            private(folder / name)
        data = dict(scope=self.scope, timestamp=folder.name,
                    files={name: digest(folder / name) for name in PARTS})
        require(data['files']['openestate.env'] == self.scope['config'])
        return hmac.new(self.key, json.dumps(data, sort_keys=True).encode(), 'sha256').hexdigest()

    def verify(self, stamp):
        require(isinstance(stamp, str) and STAMP.fullmatch(stamp) and scope() == self.scope)
        folder = VAULT / stamp
        private(folder, True)
        seal = folder / 'signature'
        private(seal)
        require(hmac.compare_digest(self.signature(folder), seal.read_text()))
        validate_archive(folder / 'uploads.tar.gz')
        return folder

    def listing(self):
        require(scope() == self.scope)
        return sorted([p.name for p in VAULT.iterdir() if STAMP.fullmatch(p.name)
                       and not p.is_symlink() and (p / 'signature').is_file()], reverse=True)

    def backup(self):
        require(scope() == self.scope)
        before = set(VAULT.iterdir())
        command(HERE / 'backup-native.sh', '--output', VAULT, '--env-file', ENV,
                '--uploads-dir', UPLOADS)
        folder, = set(VAULT.iterdir()) - before
        require(STAMP.fullmatch(folder.name))
        signature = self.signature(folder)
        validate_archive(folder / 'uploads.tar.gz')
        with (folder / 'signature').open('x') as seal:
            seal.write(signature)
        self.verify(folder.name)
        print('Verified backup', folder.name, flush=True)
        return folder.name

    def operate(self, data):
        require(isinstance(data, dict))
        if data == {'action': 'list'}:
            return ''
        restore = data.get('action') == 'restore'
        if restore:
            require(set(data) == {'action', 'stamp', 'confirmation'})
            require(data['confirmation'] == 'RESTORE ' + DATABASE + ' ' + data['stamp'])
            self.verify(data['stamp'])
        else:
            require(data == {'action': 'backup'})
        # Quiesce the app and its background workers through the safety copy.
        healthy(self.scope['version'])
        command('systemctl', 'is-active', '--quiet', SERVICE)
        command('systemctl', 'stop', SERVICE)
        started_restore = False
        try:
            safe = self.backup()
            if restore:
                source = self.verify(data['stamp'])
                self.verify(safe)
                print('Restoring', source.name, 'safety copy', safe, flush=True)
                started_restore = True
                command(HERE / 'restore-native.sh', '--force', source, '--env-file', ENV,
                        '--uploads-dir', UPLOADS, answer=(DATABASE + '\n').encode())
        finally:
            # A partial restore needs a human. Do not start the app over a failed load.
            if not started_restore:
                command('systemctl', 'start', SERVICE)
        healthy(self.scope['version'])
        if restore:
            return 'Restored ' + source.name + '. Pre-restore backup: ' + safe + '.'
        return 'Created and checked ' + safe + '.'


def healthy(expected_version):
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args):
            return None

    client = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect)
    # Match the native installer and upgrader restart allowance.
    for _ in range(60):
        try:
            with client.open('http://127.0.0.1:3000/api/v1/health', timeout=2) as res:
                status = json.loads(res.read(4096))
            if status.get('version') == expected_version and all(status.get(k) == 'ok' for k in ('status','db','redis')):
                return
        except (OSError, ValueError):
            pass
        time.sleep(2)
    raise RuntimeError('Health check did not pass')


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(8)

    def log_message(self, *args):
        pass  # Never log request paths or operator credentials.

    def reply(self, status, content, kind='application/json'):
        self.send_response(status)
        self.send_header('Content-Type', kind + '; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.send_header('Content-Length', str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        assets = {'/': ('index.html', 'text/html'), '/app.js': ('app.js', 'text/javascript'),
                  '/app.css': ('app.css', 'text/css')}
        if self.headers.get('Host') != self.server.host or self.path not in assets:
            return self.reply(404, b'{}')
        name, kind = assets[self.path]
        self.reply(200, (HERE / 'console' / name).read_bytes(), kind)

    def do_POST(self):
        if (self.path != '/operation' or self.headers.get('Host') != self.server.host
                or self.headers.get('Origin') != 'http://' + self.server.host
                or self.headers.get('Content-Type') != 'application/json'
                or time.monotonic() >= self.server.expiry
                or not secrets.compare_digest(self.headers.get('Authorization', '').encode(),
                                              self.server.credential)):
            return self.reply(403, b'{}')
        try:
            length = int(self.headers['Content-Length'])
            require(0 < length <= 512 and not self.headers.get('Transfer-Encoding'))
            data = json.loads(self.rfile.read(length))
            message = self.server.recovery.operate(data)
            response = json.dumps(dict(message=message, copies=self.server.recovery.listing()))
        except Exception as exc:
            print('Operation stopped:', type(exc).__name__, flush=True)
            return self.reply(409, b'{}')
        self.reply(200, response.encode())


def serve():
    recovery = Recovery()
    healthy(recovery.scope['version'])
    code = secrets.token_urlsafe(32)
    with HTTPServer(('127.0.0.1', 3947), Handler) as server:
        server.host = '127.0.0.1:3947'
        server.recovery = recovery
        server.credential = ('Bearer ' + code).encode()
        server.expiry = time.monotonic() + 900
        server.timeout = 1
        print('Open http://' + server.host + ' for 15 minutes. Operator code:', code, flush=True)
        while time.monotonic() < server.expiry:
            server.handle_request()


if __name__ == '__main__':
    require(os.geteuid() == 0 and os.isatty(1))
    for path in [HERE, *HERE.parents, HERE / 'console', Path(__file__), HERE / 'lib.sh',
                 HERE / 'backup-native.sh', HERE / 'restore-native.sh', HERE / 'setup-database.sh',
                 HERE / 'openestate.env.example', *(HERE / 'console').iterdir()]:
        info = path.lstat()
        require(info.st_uid == 0 and not info.st_mode & 0o022 and not path.is_symlink())
    os.umask(0o077)
    serve()

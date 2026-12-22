"""Run as a non-root user with PostgreSQL server tools on PATH."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import threading
import time
import unittest
from unittest.mock import patch

import recovery_console as rc


class HealthTest(unittest.TestCase):
    @patch.object(rc.time, 'sleep')
    @patch.object(rc.urllib.request, 'build_opener')
    def test_restart_after_35_seconds(self, opener, sleep):
        elapsed = 0
        def wait(seconds):
            nonlocal elapsed
            elapsed += seconds
        sleep.side_effect = wait
        def connect(*args, **kwargs):
            if elapsed < 35:
                raise OSError('starting')
            return response
        response = opener.return_value.open.return_value
        response.__enter__.return_value.read.return_value = (
            b'{"version":"0.10.1","status":"ok","db":"ok","redis":"ok"}')
        opener.return_value.open.side_effect = connect
        rc.healthy('0.10.1')
        self.assertLessEqual(elapsed, 120)

    @patch.object(rc.time, 'sleep')
    @patch.object(rc.urllib.request, 'build_opener')
    def test_wrong_version_never_passes(self, opener, sleep):
        response = opener.return_value.open.return_value
        response.__enter__.return_value.read.return_value = (
            b'{"version":"0.10.0","status":"ok","db":"ok","redis":"ok"}')
        with self.assertRaises(RuntimeError):
            rc.healthy('0.10.1')
        self.assertEqual(opener.return_value.open.call_count, 60)


class ConsoleTest(unittest.TestCase):
    def setUp(self):
        if os.geteuid() == 0:
            self.skipTest('Use a non-root user for the private initdb cluster')
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        base = Path(tmp.name).resolve()
        self.addCleanup(os.umask, os.umask(0o077))
        pg = base / 'pg'
        env = dict(PATH=f"{base}:{os.environ['PATH']}", PGHOST=str(base),
                   PGPORT='55427', PGUSER='postgres', LANG='C',
                   LD_LIBRARY_PATH=os.environ.get('LD_LIBRARY_PATH', ''))
        subprocess.run(['initdb', '-U', 'postgres', '-A', 'trust', '-D', pg],
                       env=env, check=True, stdout=subprocess.DEVNULL)
        ctl = ['pg_ctl', '-D', pg]
        subprocess.run([*ctl, '-o', "-h '' -k " + str(base) + " -p 55427",
                        '-l', base / 'log', 'start'], check=True, env=env)
        self.addCleanup(subprocess.run, [*ctl, 'stop', '-m', 'fast'], env=env, check=True)
        # The synthetic URL is only for layout validation. Route every database
        # command to the private Unix socket, with no TCP listener or fallback.
        for name, script in {
            'sudo': 'test "$1 $2 $3" = "-u postgres true" && exit 0\n'
                    'test "$1 $2 $3" = "-u postgres psql" || exit 1\nshift 2\nexec "$@"',
            'systemctl': 'echo "$@" >> "$PGHOST/services"',
            'pg_dump': f'exec "{shutil.which("pg_dump")}" -h "$PGHOST" -U openestate_system -d openestate',
        }.items():
            (base / name).write_text('#!/bin/sh\nset -eu\n' + script + '\n')
            (base / name).chmod(0o700)
        patched = patch.multiple(rc, ENV=base/'openestate.env', UPLOADS=base/'uploads',
                                 VAULT=base/'vault', CURRENT=base/'current', CLEAN_ENV=env,
                                 healthy=lambda expected_version: None)
        patched.start()
        self.addCleanup(patched.stop)
        (rc.CURRENT / 'api').mkdir(parents=True)
        (rc.CURRENT / 'api/package.json').write_text('{"version":"0.10.0"}')
        rc.UPLOADS.mkdir()
        rc.ENV.write_text('PAN_ENCRYPTION_KEY=test\nTOTP_ENCRYPTION_KEY=test\n'
                          'PLUGIN_SECRET_ENCRYPTION_KEYS=1:test\n'
                          'PORT=3000\nREDIS_URL=redis://localhost:6379\n'
                          'DATABASE_URL=postgresql://openestate_app:test@localhost:5432/openestate\n'
                          'DATABASE_URL_SYSTEM=postgresql://openestate_system:test@localhost:5432/openestate\n'
                          f'UPLOADS_DIR={rc.UPLOADS}\n')
        rc.command(rc.HERE / 'setup-database.sh', '--env-file', rc.ENV)
        self.sql("CREATE TABLE companies (name text); INSERT INTO companies VALUES ('A'), ('B');"
                 "GRANT SELECT ON companies TO openestate_system")
        self.file = rc.UPLOADS / 'fixture.txt'
        self.file.write_text('original')
        self.console = rc.Recovery()
        self.addCleanup(self.console.lock.close)

    def sql(self, statement):
        return rc.command('psql', '-XAt', '-v', 'ON_ERROR_STOP=1', '-d', 'openestate',
                          '-c', statement).strip()

    def change(self):
        self.sql("INSERT INTO companies VALUES ('C')")
        self.file.write_text('changed')

    def check_state(self, changed):
        self.assertEqual(self.sql('SELECT name FROM companies ORDER BY name'),
                         'A\nB\nC' if changed else 'A\nB')
        self.assertEqual(self.file.read_text(), 'changed' if changed else 'original')

    def test_startup_checks_exact_installed_version_before_listening(self):
        with patch.object(rc, 'Recovery', return_value=self.console), \
             patch.object(rc, 'healthy', side_effect=RuntimeError('wrong release')) as check, \
             patch.object(rc, 'HTTPServer') as server:
            with self.assertRaises(RuntimeError):
                rc.serve()
            check.assert_called_once_with('0.10.0')
            server.assert_not_called()

    def test_current_patch_release_rejects_previous_release_backup(self):
        original = self.console.backup()
        (rc.CURRENT / 'api/package.json').write_text('{"version":"0.10.1"}')
        self.assertEqual(rc.scope()['version'], '0.10.1')
        with self.assertRaises(ValueError):
            self.console.verify(original)
        self.console.lock.close()
        current = rc.Recovery()
        self.addCleanup(current.lock.close)
        with self.assertRaises(ValueError):
            current.verify(original)
        self.check_state(False)

    def test_current_package_rejects_0101_backup_before_stopping_service(self):
        # Keep the vault, key, release directory and configuration unchanged.
        manifest = rc.CURRENT / 'api/package.json'
        self.console.lock.close()
        manifest.write_text('{"version":"0.10.1"}')
        old = rc.Recovery()
        try:
            stamp = old.backup()
        finally:
            old.lock.close()
        self.change()

        root = rc.HERE.parents[1]
        version = json.loads((root / 'apps/api/package.json').read_text())['version']
        self.assertEqual(version, json.loads((root / 'package.json').read_text())['version'])
        manifest.write_text(json.dumps({'version': version}))
        current = rc.Recovery()
        self.addCleanup(current.lock.close)
        self.assertEqual(current.scope['version'], version)
        with patch.object(rc, 'command') as command:
            with self.assertRaises(ValueError):
                current.operate(self.request(stamp))
            command.assert_not_called()
        self.check_state(True)

        time.sleep(1.1)
        current_stamp = current.backup()
        self.assertEqual(current.verify(current_stamp), rc.VAULT / current_stamp)
        for unsupported in (version + '-rc.1', version + '.1'):
            manifest.write_text(json.dumps({'version': unsupported}))
            with self.assertRaises(ValueError):
                rc.scope()

    def request(self, stamp):
        return dict(action='restore', stamp=stamp, confirmation='RESTORE openestate ' + stamp)

    def test_roundtrip(self):
        self.console.operate(dict(action='backup'))
        original, = self.console.listing()
        self.change()
        time.sleep(1.1)
        self.console.operate(self.request(original))
        self.check_state(False)
        safety, _ = self.console.listing()
        time.sleep(1.1)
        self.console.operate(self.request(safety))
        self.check_state(True)

    @unittest.skipUnless(os.getenv('RECOVERY_BROWSER') == '1', 'optional Playwright check')
    def test_browser(self):
        with rc.HTTPServer(('127.0.0.1', 0), rc.Handler) as server:
            server.host = '127.0.0.1:' + str(server.server_port)
            server.recovery = self.console
            server.credential = b'Bearer disposable-test-only'
            server.expiry = time.monotonic() + 180
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()

            def exercise(action, width):
                subprocess.run(['node', rc.HERE / 'test-recovery-browser.cjs',
                                server.host, action, str(width)], check=True, timeout=50)

            try:
                exercise('backup', 1280)
                self.change()
                exercise('restore', 390)
                self.check_state(False)
                exercise('restore', 1280)
                self.check_state(True)
                exercise('backup', 390)
                self.assertEqual(len(self.console.listing()), 4)
            finally:
                server.shutdown()
                thread.join()

    def test_refusals(self):
        (rc.UPLOADS / 'link').symlink_to(self.file)
        with self.assertRaises(ValueError):
            self.console.backup()
        (rc.UPLOADS / 'link').unlink()
        self.assertEqual(self.console.listing(), [])
        time.sleep(1.1)
        original = self.console.backup()
        self.change()
        for data in [self.request('../other'), dict(self.request(original), confirmation=''),
                     dict(self.request(original), path='/tmp'), dict(action='upload')]:
            with self.assertRaises(ValueError):
                self.console.operate(data)
        with patch.object(self.console, 'backup', side_effect=OSError):
            with self.assertRaises(OSError):
                self.console.operate(self.request(original))
        self.assertTrue((rc.VAULT.parent/'services').read_text().endswith('start openestate-api\n'))
        with patch.object(self.console, 'key', os.urandom(32)):
            with self.assertRaises(ValueError):
                self.console.verify(original)
        env = rc.ENV.read_text()
        for content in [env + '# new config', env.replace('localhost', 'remote'), env + 'PG_HOST=remote\n']:
            rc.ENV.write_text(content)
            with self.assertRaises(ValueError):
                self.console.verify(original)
        rc.ENV.write_text(env)
        (rc.VAULT / original / 'db.sql').write_text('invalid')
        with self.assertRaises(ValueError):
            self.console.operate(self.request(original))
        (rc.CURRENT / 'api/package.json').write_text('{"version":"0.9.1"}')
        with self.assertRaises(ValueError):
            rc.scope()
        self.check_state(True)


if __name__ == '__main__':
    unittest.main()

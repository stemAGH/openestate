#!/usr/bin/env bash
# Run unprivileged with nginx, curl and Python 3. No system site or service.
set -euo pipefail
cd "$(dirname "$0")"
source ./update-access-log.sh
root=$(mktemp -d)
trap 'if [[ -f $root/nginx.pid ]]; then kill -QUIT "$(cat "$root/nginx.pid")"; fi; rm -rf "$root"' EXIT
mkdir "$root/sites-available" "$root/sites-enabled"
site="$root/sites-available/openestate"
ln -s "$site" "$root/sites-enabled/openestate"
port=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')
template="$root/template"
sed -e "s/listen 80;/listen 127.0.0.1:$port;/" -e '/listen \[::\]:80;/d' \
    -e "s#/var/log/nginx/access.log#$root/access.log#" \
    -e 's#proxy_pass .*;#return 204;#' openestate.conf.template > "$template"
cat > "$root/nginx.conf" <<CONFIG
pid $root/nginx.pid;
error_log $root/error.log;
events {}
http {
  access_log $root/default.log combined;
  client_body_temp_path $root/client;
  proxy_temp_path $root/proxy;
  fastcgi_temp_path $root/fastcgi;
  scgi_temp_path $root/scgi;
  uwsgi_temp_path $root/uwsgi;
  include $root/sites-enabled/*;
}
CONFIG
nginx() { command nginx -p "$root/" -e "$root/error.log" -c "$root/nginx.conf" "$@"; }
systemctl() { [[ "$*" == 'reload nginx' ]] && nginx -s reload; }
probe() {
  local status
  status=$(curl --noproxy '*' -sS -o /dev/null -w '%{http_code}' \
    -e 'https://example.invalid/?search=02079460124' \
    "http://127.0.0.1:$port/api/v1/inquiries?search=02079460123&extra=marker")
  [[ $status == 204 ]]
  grep -Fq '"GET /api/v1/inquiries HTTP/1.1" 204 ' "$root/access.log"
  [[ ! -s $root/default.log ]]
  if grep -Eq '0207946|search|marker|example.invalid|\?' "$root/access.log"; then exit 1; fi
}
sed 's/__SERVER_NAME__/example.invalid/' "$template" > "$site"
cp "$site" "$root/expected"
nginx -t
nginx
probe
sed '/^# BEGIN OpenEstate access format$/,/^# END OpenEstate access format$/d
     /access_log /d' "$root/expected" > "$root/legacy"
cp "$root/legacy" "$site"
nginx -s reload
sleep 1
# Exercise a real failed config test and a rejected service reload.
echo 'invalid_directive;' > "$root/sites-enabled/bad"
if update_access_log "$root" "$template"; then exit 1; fi
cmp "$site" "$root/legacy"
rm "$root/sites-enabled/bad"
if (systemctl() { return 1; }; update_access_log "$root" "$template"); then exit 1; fi
cmp "$site" "$root/legacy"
echo '# operator settings' >> "$site"
if update_access_log "$root" "$template"; then exit 1; fi
grep -q 'operator settings' "$site"
cp "$root/legacy" "$site"
update_access_log "$root" "$template"
sleep 1
cmp "$site" "$root/expected"
update_access_log "$root" "$template"
probe
[[ $(wc -l < "$root/access.log") == 2 ]]
echo 'Clean install, upgrade, repeat, custom site and rollback checks passed.'

#!/usr/bin/env bash
# Also callable after an upgrade started by an older script.
set -euo pipefail

update_access_log() (
  local root=$1 template=$2
  local site="$root/sites-available/openestate" active="$root/sites-enabled/openestate"
  local name work
  if [[ ! -f $site || -L $site || ! -L $active || ! $active -ef $site ]]; then
    echo "Nonstandard nginx site. Check access logs manually per the installation guide." >&2
    return 1
  fi
  name=$(sed -nE 's/^    server_name ([A-Za-z0-9_.-]+);$/\1/p' "$site")
  if [[ ! $name =~ ^[A-Za-z0-9_.-]+$ ]]; then
    echo "Custom server names. Check access logs manually per the installation guide." >&2
    return 1
  fi
  work=$(mktemp -d "$root/sites-available/.openestate.XXXXXXXX")
  # Preserve the backup even if restoring it encounters a filesystem error.
  trap 'rm -f "$work/new" "$work/legacy"; if [[ -f $work/original ]]; then echo "Original site retained at $work/original" >&2; else rmdir "$work"; fi' EXIT
  cp -p "$site" "$work/new"
  sed "s#__SERVER_NAME__#$name#" "$template" > "$work/new"
  if cmp -s "$site" "$work/new"; then
    echo "OpenEstate path-only access logging already configured."
    return 0
  fi
  # Accept only a byte-for-byte stock site with the logging additions absent.
  sed '/^# BEGIN OpenEstate access format$/,/^# END OpenEstate access format$/d
       /^    access_log .* openestate_native_path;$/d' "$work/new" > "$work/legacy"
  if ! cmp -s "$site" "$work/legacy"; then
    echo "Customized nginx site left intact. Check access logs manually per the installation guide." >&2
    return 1
  fi
  cp -p "$site" "$work/original"
  mv "$work/new" "$site"
  if nginx -t && systemctl reload nginx; then
    rm "$work/original"
    echo "Enabled path-only OpenEstate access logging."
  else
    mv "$work/original" "$site" || return 1
    echo "nginx validation or reload failed. Restored the previous site. Check access logs manually." >&2
    return 1
  fi
)

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then
  update_access_log /etc/nginx "$(dirname "$0")/openestate.conf.template"
fi

#!/usr/bin/env bash
set -euo pipefail
dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT
script="$(dirname "$0")/native-install-proof.sh"
src="$dir/src"
home="$dir/opt"
dest="$home/releases/test"
health='{"version":"1.2.3","status":"ok","db":"ok","redis":"ok"}'
check() { bash "$script" "$1" "$src" "$home" <<<"${2:-$health}"; }
reject() {
  if check "$@" >/dev/null 2>&1; then
    echo "Unexpected success for $*" >&2
    exit 1
  fi
}

check before
reject after  # success exit with no installation
mkdir -p "$src"/apps/{api,web,portal}/dist "$dest"/{api/dist,web,portal}
ln -s "$dest" "$home/current"
reject before  # reused installation
echo '{"version":"1.2.3"}' | tee "$src/package.json" > "$dest/api/package.json"
echo api | tee "$src/apps/api/dist/main.js" > "$dest/api/dist/main.js"
echo crm | tee "$src/apps/web/dist/index.html" > "$dest/web/index.html"
reject after  # incomplete portal
echo portal | tee "$src/apps/portal/dist/index.html" > "$dest/portal/index.html"
check after
reject after "${health/1.2.3/1.2.2}"
reject after "${health/ok/down}"
reject after "${health/redis\":\"ok/redis\":\"down}"
echo '{"version":"1.2.2"}' > "$dest/api/package.json"
reject after
cp "$src/package.json" "$dest/api/package.json"
check after
echo stale > "$dest/web/index.html"
reject after
echo 'Native installation proof tests passed'

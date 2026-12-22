#!/usr/bin/env bash
# Run on the clean native-install runner only. Check the installer's actual
# outputs independently of its log, return code and machine speed.
set -euo pipefail

proof() {
  local phase="$1" src="$2" home="$3" release="$3/current" app file output
  case "$phase" in
    before)
      for file in "$release" "$home/releases" "$src"/apps/{api,web,portal}/dist; do
        if [[ -e "$file" || -L "$file" ]]; then
          echo "Expected a fresh install. Already present: $file" >&2
          return 1
        fi
      done
      ;;
    after)
      [[ -L "$release" ]] || { echo 'Missing current release link' >&2; return 1; }
      [[ "$(dirname "$(realpath -e "$release")")" == "$home/releases" ]] || {
        echo 'Current link does not select an installed release' >&2
        return 1
      }
      for app in api web portal; do
        file=index.html
        output="$release/$app"
        if [[ "$app" == api ]]; then file=main.js; output="$output/dist"; fi
        if [[ ! -s "$output/$file" ]] || ! cmp "$src/apps/$app/dist/$file" "$output/$file"; then
          echo "Missing or mismatched $app build output" >&2
          return 1
        fi
      done
      node -e '
        const fs = require("node:fs");
        const assert = require("node:assert/strict");
        const version = path => JSON.parse(fs.readFileSync(path, "utf8")).version;
        const expected = version(process.argv[1]);
        assert.match(expected, /^\d+\.\d+\.\d+/);
        assert.equal(version(process.argv[2]), expected);
        const health = JSON.parse(fs.readFileSync(0, "utf8"));
        assert.equal(health.version, expected);
        for (const field of ["status", "db", "redis"]) assert.equal(health[field], "ok", field);
        console.log("Verified fresh API, CRM and portal outputs and healthy version", expected);
      ' "$src/package.json" "$release/api/package.json"
      ;;
    *) return 2 ;;
  esac
}
proof "$1" "${2:-$(git rev-parse --show-toplevel)}" "${3:-/opt/openestate}"

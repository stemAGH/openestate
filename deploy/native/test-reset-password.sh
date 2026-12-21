#!/usr/bin/env bash
# Run after pnpm install. No root, database, credentials or service needed.
set -euo pipefail
cd "$(dirname "$0")"
source ./lib.sh
cd ../../apps/api
for sample in '-synthetic_base64url_123' '--synthetic-long-option' ' spaced value 42 ' 'quote"and$percent%'; do
  digest=$(printf '%s' "$sample" | hash_reset_password "$PWD")
  [[ $digest == '$argon2id$'* ]]
  printf '%s' "$sample" | node -e '
    const argon2 = require("@node-rs/argon2");
    const password = require("node:fs").readFileSync(0, "utf8");
    argon2.verify(process.argv[1], password).then(ok => {
      if (!ok) process.exitCode = 1;
    });
  ' "$digest"
done
echo '4 password hash round trips passed.'

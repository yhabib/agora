#!/usr/bin/env bash
# Run `npm ci` in a package directory. Skip it if its inputs did not change.
#   bash scripts/npm-ci.sh <dir>           install only if it is necessary
#   bash scripts/npm-ci.sh --force <dir>   always install
# The stamp is in node_modules, so `npm ci` removes it before each install.
set -euo pipefail

force=false
if [ "${1:-}" = --force ]; then
  force=true
  shift
fi
cd "${1:?usage: npm-ci.sh [--force] <dir>}"

stamp=node_modules/.npm-ci-stamp
# npm writes node_modules/.package-lock.json at each install, so a later `npm install` changes it.
state() {
  node -p 'process.version + " " + process.platform + " " + process.arch'
  cat package.json package-lock.json node_modules/.package-lock.json
}

if [ "$force" = false ] && [ -f "$stamp" ] && state 2>/dev/null | cmp -s - "$stamp"; then
  echo "npm-ci: $1 is up to date"
  exit 0
fi
npm ci
state >"$stamp.tmp"
mv "$stamp.tmp" "$stamp"

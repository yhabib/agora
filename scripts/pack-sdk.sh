#!/usr/bin/env bash
# Pack the JS SDK into a web app, and install it there. The same command updates it.
#   bash scripts/pack-sdk.sh <dir>   <dir> has the package.json of the app
# It must run with bash 3.2, the version on macOS.
set -euo pipefail

if [ $# -ne 1 ]; then
  echo "usage: bash scripts/pack-sdk.sh <app-dir>" >&2
  exit 2
fi
if [ ! -f "$1/package.json" ]; then
  echo "pack-sdk: $1 has no package.json" >&2
  exit 1
fi
app="$(cd "$1" && pwd)"
cd "$(dirname "$0")/.."

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

bash scripts/npm-ci.sh sdk/js
(cd sdk/js && npm run build && npm pack --silent --pack-destination "$tmp" >/dev/null)

# The name has no version, so an update does not change the package.json of the app.
tarball=vendor/agora-feedback-client.tgz
mkdir -p "$app/vendor"
mv "$tmp"/*.tgz "$app/$tarball"
(cd "$app" && npm install "./$tarball")

commit="$(git rev-parse --short HEAD)"
[ -z "$(git status --porcelain -- sdk/js)" ] || commit="$commit, with changes that are not committed"
version="$(node -p 'require("./sdk/js/package.json").version')"
echo "pack-sdk: SDK $version (Agora $commit)"
echo "Commit these files in the app: $tarball, package.json, package-lock.json"

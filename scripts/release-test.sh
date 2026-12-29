#!/usr/bin/env bash
# Tests the guard of scripts/release.sh against analytics in a bundle: the visits of each install
# would go to one person. It uses a small sample of an unpacked bundle. scripts/validate.sh runs it.
set -euo pipefail

cd "$(dirname "$0")/.."
# shellcheck source=scripts/release.sh
source scripts/release.sh
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
dist="$tmp/plugins/frontend/dist"
failures=0

sample() {
  rm -rf "${tmp:?}/"*
  mkdir -p "$tmp/canisters" "$dist/.well-known"
  for file in icp.yaml icp_appmanifest.yaml canisters/backend.wasm canisters/frontend.wasm; do echo x >"$tmp/$file"; done
  for file in .well-known/ii-app-metadata LICENSE.txt THIRD-PARTY-NOTICES.txt; do echo x >"$dist/$file"; done
  echo '<script src="/theme-init.js"></script><script type="module" crossorigin src="/assets/a.js"></script>' >"$dist/index.html"
  cp src/frontend/public/_headers "$dist/_headers"
}

# check <label> <text of the output, or "" for a correct bundle>
check() {
  local output code=0
  output="$( (check_bundle "$tmp") 2>&1)" || code=$?
  if [ -n "$2" ]; then
    [ "$code" -ne 0 ] && [[ "$output" == *"$2"* ]] && return
  else
    [ "$code" -eq 0 ] && return
  fi
  echo "release-test: FAILED: $1 (exit code $code): $output"
  failures=$((failures + 1))
}

sample
check "a correct bundle" ""
echo '<script defer src="https://example.com/a.js" data-site-id="x"></script>' >>"$dist/index.html"
check "a script of another origin" "a script of another origin"
sample
printf '<script\n  src=//example.com/a.js></script>\n' >>"$dist/index.html"
check "a script tag on two lines, with no protocol" "a script of another origin"
sample
echo '<script defer src="/a.js" data-canister-url="https://example.com"></script>' >>"$dist/index.html"
check "an analytics script on the same origin" "an analytics script"
sample
sed -i.bak "s|script-src 'self'|script-src 'self' https://example.com|" "$dist/_headers"
check "another origin in the policy" "only script-src 'self', not: script-src 'self' https://example.com"
sample
rm "$dist/_headers"
check "no policy" "no script-src"

[ "$failures" -eq 0 ] || exit 1
echo "release-test: ok"

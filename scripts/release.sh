#!/usr/bin/env bash
# Builds the files of a release:
#   agora.icp                   the bundle (icp.yaml, icp_appmanifest.yaml, the WASMs, the built admin UI)
#   backend.wasm, frontend.*    the WASMs of the bundle
#   agora-feedback-client.tgz   the npm package of the web SDK
#   SHA256SUMS                  the checksums of the files above
#   notes.md                    the section of the version in CHANGELOG.md
#
# Usage: bash scripts/release.sh <tag> <out-dir>
#        bash scripts/release.sh --check <tag>          checks only: no build, no files
#        bash scripts/release.sh --check-bundle <file>  checks a bundle that exists
#
# It publishes nothing. .github/workflows/release.yml attaches the files to the release of the tag.
# RELEASE_ALLOW_UNRELEASED=1 permits entries below "## Unreleased" (CI uses it).
# If you source this file, it only defines functions.
set -euo pipefail

fail() {
  echo "release: $*" >&2
  exit 1
}

# changelog_section <file> <heading>: prints the body of the section "## <heading>", with no
# empty lines at the start and the end.
changelog_section() {
  awk -v heading="## $2" '
    found && index($0, "## ") == 1 { exit }
    found { lines[++n] = $0; next }
    $0 == heading { found = 1 }
    END {
      first = 1
      while (first <= n && lines[first] ~ /^[[:space:]]*$/) first++
      while (n >= first && lines[n] ~ /^[[:space:]]*$/) n--
      for (i = first; i <= n; i++) print lines[i]
    }
  ' "$1"
}

# check_release <tag>: runs the checks, and sets RELEASE_NOTES.
check_release() {
  local tag="$1" file version
  [[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "the tag '$tag' must look like v1.2.3"
  for file in src/frontend/package.json sdk/js/package.json; do
    version="$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1])).version' "$file")"
    [ "$tag" = "v$version" ] || fail "the tag $tag does not match the version $version of $file"
  done
  # The guides name one version in the address of the npm package and in the Swift dependency.
  version="$(grep -noE 'releases/download/v[0-9.]+/|from: "[0-9]+\.[0-9]+\.[0-9]+"' Package.swift docs/*.md sdk/js/README.md sdk/swift/README.md |
    grep -vF -e "/${tag}/" -e "from: \"${tag#v}\"" || true)"
  [ -z "$version" ] || fail "a guide names another version than $tag: $version"
  RELEASE_NOTES="$(changelog_section CHANGELOG.md "${tag#v}")"
  grep -q '^- ' <<<"$RELEASE_NOTES" || fail "CHANGELOG.md has no '## ${tag#v}' section with a '- ' line"
  if [ "${RELEASE_ALLOW_UNRELEASED:-}" != 1 ] && [ -n "$(changelog_section CHANGELOG.md Unreleased)" ]; then
    fail "'## Unreleased' in CHANGELOG.md has entries; move them to '## ${tag#v}' first"
  fi
}

# check_bundle <dir>: fails if the unpacked bundle is not complete, or if a file of it names a
# canister of an install. Each install must find its own canisters at run time. It also fails if a
# page loads a script of another origin: the visits of each install would go to that origin.
check_bundle() {
  local dir="$1" entry dist line bad=""
  for entry in icp.yaml icp_appmanifest.yaml canisters/backend.wasm canisters/frontend.wasm; do
    [ -s "$dir/$entry" ] || fail "the bundle has no $entry"
  done
  dist="$(find "$dir/plugins" -type d -name dist)"
  [ -d "$dist" ] || fail "the bundle has no folder dist"
  for entry in index.html .well-known/ii-app-metadata LICENSE.txt THIRD-PARTY-NOTICES.txt; do
    [ -s "$dist/$entry" ] || fail "the bundle has no $entry in dist"
  done
  [ ! -e "$dist/.well-known/ic-architecture" ] || fail "the bundle has the ICP MCP manifest of an install"

  # One line for each file, so a tag on two lines is found too. No grep -q: it stops early, and with
  # pipefail the failure of tr would hide the tag.
  while IFS= read -r entry; do
    if tr '\n' ' ' <"$entry" | grep -iE "<script[^>]*[[:space:]]src[[:space:]]*=[[:space:]]*[\"']?[[:space:]]*(https?:)?//|data-canister-url" >/dev/null; then
      fail "the bundle has an analytics script or a script of another origin in ${entry#"$dir/"}"
    fi
  done < <(find "$dist" -type f -name '*.html')
  line="$(grep -oiE 'script-src[^;]*' "$dist/_headers" || true)"
  [ "$line" = "script-src 'self'" ] || fail "the policy of the bundle must have only script-src 'self', not: ${line:-no script-src}"

  # These ids are not of an install: the placeholder of the mock mode, Internet Identity, and the
  # ICP ledger, which is in the sign-in package.
  while IFS= read -r line; do
    case "${line##*:}" in
      uxrrr-q7777-77774-qaaaq-cai | rdmx6-jaaaa-aaaaa-aaadq-cai | ryjl3-tyaaa-aaaaa-aaaba-cai) ;;
      *) bad="$bad ${line#"$dir/"}" ;;
    esac
  done < <(LC_ALL=C grep -raoE '[a-z2-7]{5}(-[a-z2-7]{5}){3}-cai' "$dir" | sort -u)
  [ -z "$bad" ] || fail "the bundle names a canister of an install:$bad"
  line="$(LC_ALL=C grep -raoE '/(home|Users)/[A-Za-z0-9._-]+' "$dir" --include='*.yaml' --include='*.js' --include='*.html' --include='*.css' --include='*.txt' | head -n 1 || true)"
  [ -z "$line" ] || fail "the bundle has a path of a machine: ${line#"$dir/"}"
}

unpack() {
  tar -xzf "$1" -C "$2" || fail "cannot read the bundle $1"
}

# pack_sdk <dir>: builds the web SDK and writes its npm package to the folder.
pack_sdk() {
  mkdir -p "$1"
  bash scripts/npm-ci.sh sdk/js
  (cd sdk/js && npm run build && npm pack --pack-destination "$1")
}

main() {
  local caller="$PWD" tmp
  cd "$(dirname "${BASH_SOURCE[0]}")/.."
  tmp="$(mktemp -d)"
  # shellcheck disable=SC2064
  trap "rm -rf '$tmp'" EXIT

  if [ "$#" -ne 2 ]; then
    echo "usage: bash scripts/release.sh <tag> <out-dir> | --check <tag> | --check-bundle <file>" >&2
    exit 2
  fi
  if [ "$1" = --check ]; then
    check_release "$2"
    echo "release: the checks passed for $2"
    return
  fi
  local path="$2"
  case "$path" in /*) ;; *) path="$caller/$path" ;; esac
  if [ "$1" = --check-bundle ]; then
    unpack "$path" "$tmp"
    check_bundle "$tmp"
    echo "release: the bundle is correct"
    return
  fi

  check_release "$1"
  [ -z "$(git status --porcelain)" ] || fail "the working tree has changes; commit them first"
  mkdir -p "$path"
  [ -z "$(ls -A "$path")" ] || fail "the folder $path is not empty"

  # The deploy of one install sets these. A bundle must not have them.
  unset AGORA_SITE_URL AGORA_FRONTEND_ID AGORA_BACKEND_ID
  unset AGORA_ANALYTICS_SRC AGORA_ANALYTICS_SITE AGORA_ANALYTICS_CANISTER
  # The two builds do not depend on each other, so they run at the same time.
  pack_sdk "$tmp/sdk" >"$tmp/sdk.log" 2>&1 &
  local sdk=$!
  icp project bundle --environment ic --output "$path/agora.icp" >&2
  wait "$sdk" || {
    cat "$tmp/sdk.log" >&2
    fail "the npm package of the SDK did not build"
  }
  mkdir "$tmp/bundle"
  unpack "$path/agora.icp" "$tmp/bundle"
  check_bundle "$tmp/bundle"

  cp "$tmp/bundle/canisters/backend.wasm" "$path/backend.wasm"
  # The WASM of the static site is a gzip file.
  if gzip -t "$tmp/bundle/canisters/frontend.wasm" 2>/dev/null; then
    cp "$tmp/bundle/canisters/frontend.wasm" "$path/frontend.wasm.gz"
  else
    cp "$tmp/bundle/canisters/frontend.wasm" "$path/frontend.wasm"
  fi

  mv "$tmp"/sdk/*.tgz "$path/agora-feedback-client.tgz"

  (cd "$path" && sha256sum -- * >"$tmp/SHA256SUMS")
  mv "$tmp/SHA256SUMS" "$path/SHA256SUMS"
  printf '%s\n' "$RELEASE_NOTES" >"$path/notes.md"
  echo "release: the files of $1 are in $path"
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi

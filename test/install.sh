#!/usr/bin/env bash
# Checks who can become the first admin, on a local network of its own:
#   1. A new install: the setup code, wrong tries, a second person, an upgrade before the first admin.
#   2. An upgrade of an old version that has an admin and data: it must never make a code.
#
# Usage: bash test/install.sh [old-git-ref]    (default: origin/main)
# Requires: icp, mops, git, jq. It uses a free port and temporary identities, and removes them at the end.
set -euo pipefail

cd "$(dirname "$0")/.."
OLD_REF="${1:-origin/main}"
PKG="${ICP_HOME:-$HOME/.local/share/icp-cli}/pkg"
WORK="$(mktemp -d)"
export ICP_HOME="$WORK/home"
mkdir -p "$ICP_HOME" "$WORK/project" "$WORK/old"
# The network launcher is large, so use the copy that is already here.
[ -d "$PKG" ] && ln -s "$PKG" "$ICP_HOME/pkg"

cleanup() {
  (cd "$WORK/project" && icp network stop >/dev/null 2>&1) || true
  rm -rf "$WORK"
}
trap cleanup EXIT

echo "Build the backend of this checkout and of $OLD_REF"
mops build backend --output "$WORK/new-build" >/dev/null &
NEW_BUILD=$!
git archive "$OLD_REF" | tar -x -C "$WORK/old"
(cd "$WORK/old" && mops install >/dev/null && mops build backend --output "$WORK/old-build" >/dev/null)
wait "$NEW_BUILD"

cd "$WORK/project"
cat >icp.yaml <<YAML
networks:
  - name: local
    mode: managed
    gateway:
      port: 0
canisters:
  - name: fresh
    build:
      steps:
        - type: script
          command: cp "$WORK/new-build/backend.wasm" "\$ICP_WASM_OUTPUT_PATH"
  - name: cli
    build:
      steps:
        - type: script
          command: cp "$WORK/new-build/backend.wasm" "\$ICP_WASM_OUTPUT_PATH"
  - name: live
    build:
      steps:
        - type: script
          command: cp "$WORK/old-build/backend.wasm" "\$ICP_WASM_OUTPUT_PATH"
YAML
for name in controller owner stranger; do icp identity new "$name" --storage plaintext >/dev/null 2>&1; done
icp identity default controller >/dev/null
icp network start -d >/dev/null 2>&1
icp deploy >/dev/null 2>&1

# check NAME TEXT EXPECTED: EXPECTED is a part of TEXT.
check() {
  if [[ "$2" == *"$3"* ]]; then echo "  PASS  $1"; else
    echo "  FAIL  $1 (want: $3)"
    echo "        $2"
  fi
}
# as IDENTITY CANISTER METHOD [ARGS]
as() { icp canister call "$2" "$3" "${4:-()}" --identity "$1" 2>&1 | tr -s ' \n' ' '; }
codes() { icp canister logs "$1" --identity controller | grep -oE 'Setup code: [0-9a-f-]+' | cut -d' ' -f3; }
count() { codes "$1" | wc -l | tr -d ' '; }
new_wasm() { icp canister install "$1" --mode upgrade --wasm "$WORK/new-build/backend.wasm" --yes >/dev/null 2>&1; }
wait_for_codes() {
  for _ in $(seq 30); do
    [ "$(count "$1")" -ge "$2" ] && return
    sleep 1
  done
}
OWNER="$(icp identity principal --identity owner)"

# Each part has its own canister, so the parts run at the same time.
new_install() {
  echo "A new install"
  wait_for_codes fresh 1
  check "it writes one code" "$(count fresh)" 1
  CODE="$(codes fresh | tail -1)"
  check "the code has 128 bits" "$(grep -cE '^[0-9a-f]{4}(-[0-9a-f]{4}){7}$' <<<"$CODE")" 1
  check "it has no admin" "$(as anonymous fresh hasAdmin)" "(false)"
  if icp canister logs fresh --identity stranger >/dev/null 2>&1; then LOG=open; else LOG=closed; fi
  check "a stranger cannot read the log" "$LOG" closed
  check "a stranger cannot add an admin" "$(as stranger fresh addAdmin "(principal \"$OWNER\")")" notAuthorized
  check "a stranger cannot list the admins" "$(as stranger fresh listAdmins)" notAuthorized
  check "the anonymous identity cannot use the code" "$(as anonymous fresh claimAdmin "(\"$CODE\")")" notAuthorized
  check "the code is not written again in the same minute" "$(as stranger fresh writeSetupCode)" rateLimited
  check "the anonymous identity cannot write the code" "$(as anonymous fresh writeSetupCode)" notAuthorized
  LAST="${CODE: -1}"
  [ "$LAST" = 0 ] && NEAR="${CODE%?}1" || NEAR="${CODE%?}0"

  echo "An upgrade before the first admin"
  new_wasm fresh
  wait_for_codes fresh 2
  NEW_CODE="$(codes fresh | tail -1)"
  check "it writes a new code" "$([ "$NEW_CODE" != "$CODE" ] && echo different)" different
  check "the old code stopped" "$(as owner fresh claimAdmin "(\"$CODE\")")" "invalid setup code"
  # The tries of one identity must be in one minute.
  while [ $((10#$(date +%S))) -gt 30 ]; do sleep 1; done
  for text in "$NEAR" "" setup "$CODE" "${NEW_CODE:0:20}"; do
    check "the wrong code '$text' fails" "$(as stranger fresh claimAdmin "(\"$text\")")" "invalid setup code"
  done
  check "after 5 wrong tries, the correct code fails too" "$(as stranger fresh claimAdmin "(\"$NEW_CODE\")")" rateLimited

  echo "The first admin"
  SPACED="$(tr 'a-f-' 'A-F ' <<<"$NEW_CODE")"
  check "a stranger does not lock out the owner" "$(as owner fresh claimAdmin "(\"$SPACED\")")" "(variant { ok })"
  check "it has an admin" "$(as anonymous fresh hasAdmin)" "(true)"
  check "the owner is the only admin" "$(as owner fresh listAdmins)" "{ ok = vec { principal \"$OWNER\"; } }"
  check "the code works one time" "$(as stranger fresh claimAdmin "(\"$NEW_CODE\")")" notAuthorized
  check "nobody can write a code" "$(as stranger fresh writeSetupCode)" notAuthorized
  check "the last admin stays" "$(as owner fresh removeAdmin "(principal \"$OWNER\")")" "cannot remove the last admin"
  new_wasm fresh
  sleep 3
  check "an upgrade makes no code" "$(count fresh)" 2
}

old_install() {
  echo "An old install with an admin and data ($OLD_REF)"
  check "a controller adds the admin" "$(as controller live addAdmin "(principal \"$OWNER\")")" "(variant { ok })"
  KEY="$(as owner live createProject '(record { id = "app-one"; name = "App one"; description = ""; color = "teal"; allowedOrigins = vec {} })' | grep -oE 'agp_[0-9a-f]{32}')"
  SENT="$(as anonymous live submitFeedback "(\"$KEY\", record { kind = variant { bug }; message = \"It stops\"; title = null; name = null; email = null; userId = null; metadata = vec {} })")"
  TOKEN="$(grep -oE 'agt_[0-9a-f]{48}' <<<"$SENT")"
  as owner live reply '(1, "Fixed")' >/dev/null
  BEFORE="$(as anonymous live getThread "(1, \"$TOKEN\")")"
  check "it has a thread with a reply" "$BEFORE" Fixed
  new_wasm live
  sleep 5
  check "it has an admin" "$(as anonymous live hasAdmin)" "(true)"
  check "it writes no code" "$(count live)" 0
  check "nobody can use a code" "$(as stranger live claimAdmin '("0000-0000-0000-0000-0000-0000-0000-0000")')" notAuthorized
  check "nobody can write a code" "$(as stranger live writeSetupCode)" notAuthorized
  check "a call of a stranger makes no code" "$(count live)" 0
  check "the admin stays" "$(as owner live listAdmins)" "{ ok = vec { principal \"$OWNER\"; } }"
  check "the project key stays" "$(as owner live listProjects)" "$KEY"
  check "the thread stays" "$(as anonymous live getThread "(1, \"$TOKEN\")")" "$BEFORE"
}

controller_first() {
  echo "A new install, where a controller adds the admin"
  wait_for_codes cli 1
  CODE="$(codes cli | tail -1)"
  check "a controller adds the admin" "$(as controller cli addAdmin "(principal \"$OWNER\")")" "(variant { ok })"
  check "the code stops" "$(as stranger cli claimAdmin "(\"$CODE\")")" notAuthorized
}

new_install >"$WORK/1" 2>&1 &
old_install >"$WORK/2" 2>&1 &
controller_first >"$WORK/3" 2>&1 &
OK=1
for job in $(jobs -p); do wait "$job" || OK=0; done
cat "$WORK/1" "$WORK/2" "$WORK/3"
if [ "$OK" = 0 ] || grep -q "^  FAIL" "$WORK/1" "$WORK/2" "$WORK/3"; then
  echo "install: FAILED" >&2
  exit 1
fi
echo "install: all checks passed"

#!/usr/bin/env bash
# Tests a release bundle as a stranger uses it: unpack it in an empty folder, install it on a clean
# local network, become the admin with the setup code, send feedback, reply, read the reply, then
# upgrade with the data in it.
#   bash scripts/bundle-test.sh <agora.icp> [<newer agora.icp>]
# With no second file, the upgrade uses the same bundle. PORT is the port of the gateway (default 8765).
# It needs icp, node and curl. It makes a temporary identity, and it stops what it started.
set -euo pipefail

if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
  echo "usage: bash scripts/bundle-test.sh <agora.icp> [<newer agora.icp>]" >&2
  exit 2
fi
bundle="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
newer="${2:-$1}"
newer="$(cd "$(dirname "$newer")" && pwd)/$(basename "$newer")"
port="${PORT:-8765}"
tmp="$(mktemp -d)"
identity="agora-bundle-test-$$"
started=false

cleanup() {
  if [ "$started" = true ]; then
    (cd "$tmp/agora" && icp network stop) >/dev/null 2>&1 || true
  fi
  icp identity delete "$identity" >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT

fail() {
  echo "bundle-test: FAILED: $*" >&2
  exit 1
}
ok() { echo "bundle-test: ok: $*"; }

# want <label> <text> <output>
want() {
  [[ "$3" == *"$2"* ]] || fail "$1: no '$2' in: $3"
  ok "$1"
}
call() { icp canister call backend "$@" --identity "$identity" 2>&1; }
post() { curl -sS --max-time 30 -X POST -H 'Content-Type: application/json' --data "$2" "$api$1"; }
json() { node -p 'JSON.parse(require("fs").readFileSync(0, "utf8"))'"$1"; }

unpack() {
  tar -xzf "$1" -C "$tmp/agora"
  # A bundle names no network, so the test sets a port that is probably free.
  sed -i.bak 's/^networks: \[\]$//' "$tmp/agora/icp.yaml"
  printf '\nnetworks:\n- name: local\n  mode: managed\n  gateway:\n    port: %s\n' "$port" >>"$tmp/agora/icp.yaml"
}

mkdir "$tmp/agora"
icp identity new "$identity" --storage plaintext --quiet >/dev/null
unpack "$bundle"
cd "$tmp/agora"
started=true
icp network start -d >/dev/null
icp deploy --identity "$identity"
backend="$(icp canister status backend --id-only --identity "$identity")"
frontend="$(icp canister status frontend --id-only --identity "$identity")"
api="http://$backend.localhost:$port/api/v1"
site="http://$frontend.localhost:$port"

want "the API answers" '"service":"agora"' "$(curl -sS --max-time 30 "$api/health" | tr -d ' ')"
page="$(curl -sS --max-time 30 -D "$tmp/headers" "$site/")"
want "the admin UI loads" '<title>Agora' "$page"
want "the admin UI knows its backend" "$backend" "$(node -p 'decodeURIComponent(decodeURIComponent(require("fs").readFileSync(process.argv[1], "utf8")))' "$tmp/headers")"
for file in LICENSE.txt THIRD-PARTY-NOTICES.txt .well-known/ii-app-metadata; do
  [ "$(curl -sS --max-time 30 -o /dev/null -w '%{http_code}' "$site/$file")" = 200 ] || fail "$site/$file does not load"
done

# README.md, "Work with an assistant", names this file. A new icp can change the folder.
manifest=plugins/frontend/0/dirs/src/frontend/dist/.well-known/ic-architecture
architecture() { curl -sS --max-time 30 -w ' %{content_type}' "$site/.well-known/ic-architecture"; }
want "a new install is not on ICP MCP" text/html "$(architecture)"

want "a new install has no admin" false "$(call hasAdmin '()' --query)"
want "a person with no access cannot make a project" notAuthorized "$(call createProject '(record { id = "sample"; name = "Sample"; description = ""; color = "blue"; allowedOrigins = vec {} })')"
want "a wrong code gives no access" err "$(call claimAdmin '("wrong")')"
code="$(icp canister logs backend --identity "$identity" | sed -n 's/.*Setup code: *\([^ "]*\).*/\1/p' | tail -n 1)"
[ -n "$code" ] || fail "the log has no setup code: $(icp canister logs backend --identity "$identity")"
want "the setup code makes the first admin" ok "$(call claimAdmin "(\"$code\")")"
want "the code works one time" err "$(call claimAdmin "(\"$code\")")"

project="$(call createProject '(record { id = "sample"; name = "Sample"; description = ""; color = "blue"; allowedOrigins = vec {} })')"
key="$(grep -oE 'agp_[0-9a-f]{32}' <<<"$project" | head -n 1 || true)"
[ -n "$key" ] || fail "no key in: $project"
receipt="$(post "/feedback?key=$key" '{"kind":"bug","message":"The timer stops.","metadata":{"about":"Rest timer"}}')"
want "an app sends feedback" '"token"' "$receipt"
id="$(json .id <<<"$receipt")"
token="$(json .token <<<"$receipt")"
want "the admin replies" ok "$(call reply "($id, \"Fixed in the next version.\")")"
thread() { curl -sS --max-time 30 "$api/feedback/$id?token=$token"; }
want "the app reads the reply" 'Fixed in the next version.' "$(thread)"

[ -d "$(dirname "$manifest")" ] || fail "the bundle has no folder for $manifest"
printf '{"version":"1.0.0","canisters":[{"id":"%s"},{"id":"%s"}]}\n' "$frontend" "$backend" >"$manifest"
icp deploy --no-create --yes --identity "$identity" >/dev/null

cd "$tmp"
unpack "$newer"
cd "$tmp/agora"
ids=.icp/cache/mappings/local.ids.json
mv "$ids" "$tmp/ids.json"
if out="$(icp deploy --no-create --yes --identity "$identity" 2>&1)"; then fail "an upgrade with no file of the ids did not stop"; fi
want "an upgrade with no file of the ids stops" 'do not exist: backend, frontend' "$out"
[ ! -e "$ids" ] || fail "the upgrade with no file of the ids made canisters"
mv "$tmp/ids.json" "$ids"
icp deploy --no-create --yes --identity "$identity"
want "the upgrade keeps the ICP MCP manifest" "$backend" "$(architecture)"
want "the manifest is JSON" application/json "$(architecture)"
want "the upgrade keeps the thread" 'Fixed in the next version.' "$(thread)"
want "the upgrade keeps the admin and the project" "$key" "$(call listProjects '()' --query)"
want "the upgrade makes no new setup code" err "$(call claimAdmin "(\"$code\")")"
want "the user answers after the upgrade" '"author"' "$(post "/feedback/$id/messages?token=$token" '{"body":"Thank you."}')"
rm "$manifest"
icp deploy --no-create --yes --identity "$identity" >/dev/null
want "with no file, ICP MCP is off again" text/html "$(architecture)"
echo "bundle-test: all checks passed"

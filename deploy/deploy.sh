#!/usr/bin/env bash
# Build this project from the source, and upgrade an install that exists.
#   bash deploy/deploy.sh engine   cloud engine (needs deploy/owner.sh, see deploy/owner.example.sh)
#   bash deploy/deploy.sh local    local network
# An engine deploy covers every canister, and it never creates one. It accepts one flag for
# icp deploy: --yes, for a breaking Candid change.
# The project values are in deploy/config.sh.
set -euo pipefail

cd "$(dirname "$0")/.."
source deploy/config.sh

fail() {
  echo "deploy: $*" >&2
  exit 1
}

warn() {
  echo "deploy: warning: $*" >&2
}

# Read deploy/owner.sh, and make sure that the ids file of icp names the same canisters.
# Without the ids file, icp deploy does not find the canisters of this install.
load_owner() {
  local owner=deploy/owner.sh ids="$1" name expected
  [ -f "$owner" ] || fail "$owner is missing; copy deploy/owner.example.sh to $owner and fill it in"
  IDENTITY='' PRINCIPAL='' BACKEND_ID='' FRONTEND_ID='' SITE_URL='' ICP_MCP=''
  ANALYTICS_SRC='' ANALYTICS_SITE='' ANALYTICS_CANISTER=''
  # shellcheck source=deploy/owner.example.sh
  source "$owner"
  for name in IDENTITY PRINCIPAL; do
    [ -n "${!name}" ] || fail "$name is empty in $owner"
  done
  for name in BACKEND_ID FRONTEND_ID; do
    [[ "${!name}" =~ ^[a-z2-7]{5}(-[a-z2-7]{5}){3}-cai$ ]] || fail "$name in $owner is not a canister id"
  done
  expected="{\"backend\":\"$BACKEND_ID\",\"frontend\":\"$FRONTEND_ID\"}"
  if [ ! -s "$ids" ]; then
    mkdir -p "$(dirname "$ids")"
    printf '%s\n' "$expected" >"$ids"
    echo "deploy: made $ids from $owner"
  fi
  [ "$(node -p 'const { backend, frontend } = JSON.parse(require("fs").readFileSync(process.argv[1])); JSON.stringify({ backend, frontend })' "$ids")" = "$expected" ] ||
    fail "$ids and $owner do not name the same canisters; correct the wrong file"

  # The build of the frontend reads these (icp.yaml).
  unset AGORA_SITE_URL AGORA_BACKEND_ID AGORA_FRONTEND_ID
  unset AGORA_ANALYTICS_SRC AGORA_ANALYTICS_SITE AGORA_ANALYTICS_CANISTER
  if [ -n "$SITE_URL" ]; then
    export AGORA_SITE_URL="$SITE_URL"
  fi
  if [ -n "$ANALYTICS_SRC$ANALYTICS_SITE$ANALYTICS_CANISTER" ]; then
    for name in ANALYTICS_SRC ANALYTICS_SITE ANALYTICS_CANISTER; do
      [ -n "${!name}" ] || fail "$name is empty in $owner; set the three analytics values, or none"
      export "AGORA_$name=${!name}"
    done
  fi
  if [ "$ICP_MCP" = true ]; then
    export AGORA_BACKEND_ID="$BACKEND_ID" AGORA_FRONTEND_ID="$FRONTEND_ID"
  fi
}

check_clean() {
  [ -z "$(git status --porcelain)" ] || fail "the working tree has changes; commit or remove them first"
}

check_source() {
  [ "$(git branch --show-current)" = main ] || fail "switch to main first"
  check_clean
  git fetch --quiet origin main
  [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] ||
    fail "main is not the same as origin/main; run git pull or git push first"
}

check_identity() {
  local principal
  if ! principal="$(icp identity principal --identity "$IDENTITY" 2>/dev/null)"; then
    echo "deploy: identity $IDENTITY needs a new sign-in"
    icp identity reauth "$IDENTITY"
    principal="$(icp identity principal --identity "$IDENTITY")"
  fi
  [ "$principal" = "$PRINCIPAL" ] || fail "identity $IDENTITY is $principal, not $PRINCIPAL"
}

verify_engine() {
  local id url sha
  id="$(node -p "require('./$1')['$FRONTEND']")"
  url="https://$id.icp.net"
  sha="$(icp canister metadata "$FRONTEND" service:git:sha -e "$ENGINE_ENV" --identity "$IDENTITY" || true)"
  [ "${sha//\"/}" = "$(git rev-parse HEAD)" ] || warn "service:git:sha is '$sha', not $(git rev-parse HEAD)"
  curl -fsS -o /dev/null "$url$ICON_PATH" || warn "the icon does not load from $url$ICON_PATH"
  echo "deploy: finished; open $url"
}

deploy_engine() {
  local ids=".icp/data/mappings/$ENGINE_ENV.ids.json" arg name names
  for arg in "$@"; do
    case "$arg" in
      -y | --yes) ;;
      *) fail "'$arg' is not allowed; an engine deploy accepts only --yes" ;;
    esac
  done
  load_owner "$ids"
  check_source
  check_identity
  prepare_engine
  check_clean
  names="$(icp canister list -e "$ENGINE_ENV")" || fail "icp canister list failed"
  [ -n "$names" ] || fail "icp canister list found no canisters"
  for name in $names; do
    grep -q "\"$name\"" "$ids" || fail "$name has no id in $ids; restore it before you deploy"
  done
  # --no-create: a deploy that does not find a canister must stop. A new canister is empty.
  # The CLI does not permit --subnet or --engine with it: the ids file names the canisters.
  icp deploy -e "$ENGINE_ENV" --identity "$IDENTITY" --no-create "$@"
  after_engine_deploy
  verify_engine "$ids"
}

case "${1:-}" in
  engine)
    deploy_engine "${@:2}"
    ;;
  local)
    [ "$#" -eq 1 ] || fail "a local deploy accepts no arguments"
    deploy_local
    ;;
  *)
    echo "usage: bash deploy/deploy.sh engine [--yes] | local" >&2
    exit 2
    ;;
esac

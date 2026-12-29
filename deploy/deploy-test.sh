#!/usr/bin/env bash
# Tests the guards of deploy/deploy.sh in a temporary repository, with a stub of icp.
# It uses no network and no real identity. scripts/validate.sh runs it.
set -euo pipefail

cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

backend=aaaaa-aaaaa-aaaaa-aaaab-cai
frontend=aaaaa-aaaaa-aaaaa-aaaac-cai
ids=.icp/data/mappings/ic.ids.json
calls="$tmp/calls"
failures=0

mkdir -p "$tmp/bin" "$tmp/repo/deploy" "$tmp/repo/scripts"
cp deploy/deploy.sh deploy/config.sh "$tmp/repo/deploy/"
cp .gitignore "$tmp/repo/"
echo 'echo "validate site=${AGORA_SITE_URL:-} mcp=${AGORA_BACKEND_ID:-} analytics=${AGORA_ANALYTICS_SRC:-},${AGORA_ANALYTICS_SITE:-},${AGORA_ANALYTICS_CANISTER:-}" >>"$CALLS"' >"$tmp/repo/scripts/validate.sh"
cat >"$tmp/bin/icp" <<'STUB'
#!/usr/bin/env bash
case "$1 $2" in
  "identity principal") echo "${STUB_PRINCIPAL:-me}" ;;
  "canister list") printf 'backend\nfrontend\n' ;;
  "canister metadata") git rev-parse HEAD ;;
  "deploy "*)
    # The real CLI refuses these together.
    [[ " $* " == *" --no-create "* && " $* " =~ \ --(subnet|engine)\  ]] && { echo "error: cannot be used with '--no-create'" >&2; exit 2; }
    echo "icp $*" >>"$CALLS"
    ;;
  *) echo "icp $*" >>"$CALLS" ;;
esac
STUB
printf '#!/usr/bin/env bash\nexit 0\n' | tee "$tmp/bin/mops" >"$tmp/bin/curl"
chmod +x "$tmp/bin/"*
export PATH="$tmp/bin:$PATH" CALLS="$calls"

cd "$tmp/repo"
git init -q -b main
git config user.name test
git config user.email test@example.com
git config commit.gpgsign false
git add -A
git commit -qm test
git init -q --bare "$tmp/origin"
git remote add origin "$tmp/origin"
git push -q origin main 2>/dev/null

owner() {
  printf '%s\n' IDENTITY=id PRINCIPAL=me "BACKEND_ID=$backend" "FRONTEND_ID=$frontend" "$@" >deploy/owner.sh
}

# check <label> <text of the output, or "" for a deploy> [arguments of the deploy]
check() {
  local label="$1" want="$2" output code=0
  shift 2
  : >"$calls"
  output="$(bash deploy/deploy.sh engine "$@" 2>&1)" || code=$?
  if [ -n "$want" ]; then
    [ "$code" -ne 0 ] && [[ "$output" == *"$want"* ]] && ! grep -q '^icp deploy' "$calls" && return
  else
    [ "$code" -eq 0 ] && grep -q "^icp deploy -e ic --identity id --no-create${*:+ $*}\$" "$calls" && return
  fi
  echo "deploy-test: FAILED: $label (exit code $code)"
  printf '%s\n' "$output" | sed 's/^/  /'
  failures=$((failures + 1))
}

check "no owner file" "deploy/owner.sh is missing"
owner BACKEND_ID=
check "no backend id" "BACKEND_ID in deploy/owner.sh is not a canister id"
owner IDENTITY=
check "no identity" "IDENTITY is empty"
[ ! -e "$ids" ] || { echo "deploy-test: FAILED: a wrong owner file made $ids"; failures=$((failures + 1)); }

owner
check "a flag that is not allowed" "is not allowed" --mode=reinstall
STUB_PRINCIPAL=other check "another identity" "is other, not me"
# A value in the shell of the person who deploys must not reach the build.
AGORA_ANALYTICS_SRC=https://other.example/a.js AGORA_SITE_URL=https://other.example check "no ids file: made from the owner file" ""
[ "$(cat "$ids")" = "{\"backend\":\"$backend\",\"frontend\":\"$frontend\"}" ] ||
  { echo "deploy-test: FAILED: $ids is wrong"; failures=$((failures + 1)); }
grep -qx 'validate site= mcp= analytics=,,' "$calls" || { echo "deploy-test: FAILED: the build got a setting"; failures=$((failures + 1)); }

owner SITE_URL=https://example.com ICP_MCP=true
check "the settings of the build" "" --yes
grep -qx "validate site=https://example.com mcp=$backend analytics=,," "$calls" ||
  { echo "deploy-test: FAILED: the build did not get the settings"; failures=$((failures + 1)); }

owner ANALYTICS_SRC=https://example.com/a.js ANALYTICS_SITE=sample ANALYTICS_CANISTER=https://example.com
check "the analytics" ""
grep -qx "validate site= mcp= analytics=https://example.com/a.js,sample,https://example.com" "$calls" ||
  { echo "deploy-test: FAILED: the build did not get the analytics"; failures=$((failures + 1)); }
owner ANALYTICS_SRC=https://example.com/a.js ANALYTICS_SITE=sample
check "analytics with a missing value" "ANALYTICS_CANISTER is empty"
owner

echo "{\"backend\":\"$frontend\",\"frontend\":\"$frontend\"}" >"$ids"
check "other ids in the ids file" "do not name the same canisters"
rm "$ids"
touch change
check "a change that is not committed" "the working tree has changes"
rm change
git switch -q -c other
check "another branch" "switch to main first"

[ "$failures" -eq 0 ] || exit 1
echo "deploy-test: ok"

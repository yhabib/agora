#!/usr/bin/env bash
# Run all checks in parallel. The exit code is 1 if one check fails.
#   bash scripts/validate.sh            before each push
#   bash scripts/validate.sh --deploy   clean npm install, no Swift tests (deploy/config.sh uses it)
# It must run with bash 3.2, the version on macOS.
set -euo pipefail

cd "$(dirname "$0")/.."

deploy=false
force=
case "${1:-}" in
  "") ;;
  --deploy)
    deploy=true
    force=--force
    ;;
  *)
    echo "usage: bash scripts/validate.sh [--deploy]" >&2
    exit 2
    ;;
esac

logs="$(mktemp -d)"
names=()
pids=()

cleanup() {
  rm -rf "$logs"
}
trap cleanup EXIT
# With job control, each check has its own process group, so a stop also ends its children.
set -m
stop() {
  local pid
  for pid in ${pids[@]+"${pids[@]}"}; do
    kill -TERM -- "-$pid" 2>/dev/null || true
  done
  exit 130
}
trap stop INT TERM

start() {
  local name="$1"
  shift
  (
    SECONDS=0
    code=0
    bash -euo pipefail -c "$*" || code=$?
    echo "$name: ${SECONDS}s"
    exit "$code"
  ) >"$logs/$name" 2>&1 </dev/null &
  names+=("$name")
  pids+=("$!")
}

# Wait for each check that started, then print the logs in the start order.
finish() {
  local i failed=""
  for i in "${!pids[@]}"; do
    if wait "${pids[$i]}"; then
      echo "=== ${names[$i]}: ok"
    else
      echo "=== ${names[$i]}: FAILED"
      failed="$failed ${names[$i]}"
    fi
    cat "$logs/${names[$i]}"
  done
  names=()
  pids=()
  if [ -n "$failed" ]; then
    echo "validate: failed:$failed" >&2
    exit 1
  fi
}

start install-frontend "bash scripts/npm-ci.sh $force src/frontend"
start install-js-sdk "bash scripts/npm-ci.sh $force sdk/js"
start install-backend "mops install --locked"
finish

start backend "mops check && mops test"
start deploy-guards "bash deploy/deploy-test.sh"
start release-guards "bash scripts/release-test.sh"
start licenses "node scripts/notices.mjs --check"
start frontend-lint "cd src/frontend && npm run lint"
# The build creates src/bindings from backend.did, then checks the types.
start frontend-build "cd src/frontend && npm run build"
start js-sdk-typecheck "cd sdk/js && npm run typecheck"
start js-sdk-test "cd sdk/js && npm test"
start js-sdk-build "cd sdk/js && npm run build"
if [ "$deploy" = false ]; then
  if [ "$(uname)" = Darwin ]; then
    start swift-sdk "cd sdk/swift && swift test"
  else
    echo "validate: the Swift SDK tests did not run, because they need macOS"
  fi
fi
finish
echo "validate: all checks passed"

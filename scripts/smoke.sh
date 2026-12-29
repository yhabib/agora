#!/usr/bin/env bash
# HTTP smoke test for the Agora backend's public API (docs/API.md).
#
# Usage: scripts/smoke.sh
#
# Environment (all optional, auto-detected when unset):
#   CANISTER_ID   backend canister id      (icp canister status backend --id-only)
#   GATEWAY_URL   HTTP gateway base URL    (icp network status --json → gateway_url)
#   BASE_URL      full API origin, e.g. https://<id>.icp.net (overrides the two above)
#   AGORA_KEY     project API key to submit with. When unset, the script creates
#                 (or re-keys) the project $SMOKE_PROJECT via Candid, which needs
#                 the current icp identity to be an admin.
#   SMOKE_PROJECT project id used for that (default: smoke-test)
#   ICP_ENV       extra args for icp, e.g. "-e ic" (default: local network)
#
# Requires: curl, jq, icp.
set -uo pipefail

cd "$(dirname "$0")/.."

ICP_ARGS=${ICP_ENV:-}
SMOKE_PROJECT=${SMOKE_PROJECT:-smoke-test}

if [[ -z "${BASE_URL:-}" ]]; then
  CANISTER_ID=${CANISTER_ID:-$(icp canister status backend --id-only $ICP_ARGS 2>/dev/null)}
  GATEWAY_URL=${GATEWAY_URL:-$(icp network status --json 2>/dev/null | jq -r '.gateway_url // empty')}
  if [[ -z "$CANISTER_ID" || -z "$GATEWAY_URL" ]]; then
    echo "Cannot detect CANISTER_ID / GATEWAY_URL; set them (or BASE_URL)." >&2
    exit 2
  fi
  # http://127.0.0.1:8000/ → http://<id>.localhost:8000
  port=$(sed -E 's#^https?://[^:/]+:?([0-9]*)/?.*$#\1#' <<<"$GATEWAY_URL")
  scheme=$(sed -E 's#^(https?)://.*#\1#' <<<"$GATEWAY_URL")
  BASE_URL="${scheme}://${CANISTER_ID}.localhost${port:+:$port}"
fi
API="$BASE_URL/api/v1"

if [[ -z "${AGORA_KEY:-}" ]]; then
  out=$(icp canister call backend createProject \
    "(record { id = \"$SMOKE_PROJECT\"; name = \"Smoke test\"; description = \"Created by scripts/smoke.sh\"; color = \"slate\"; allowedOrigins = vec {} })" $ICP_ARGS 2>&1)
  if grep -q conflict <<<"$out"; then
    out=$(icp canister call backend rotateProjectKey "(\"$SMOKE_PROJECT\")" $ICP_ARGS 2>&1)
  fi
  AGORA_KEY=$(grep -oE 'agp_[0-9a-f]{32}' <<<"$out" | head -1)
  if [[ -z "$AGORA_KEY" ]]; then
    echo "Could not obtain an API key (is your identity an admin?):" >&2
    echo "$out" >&2
    exit 2
  fi
  # An earlier run in the same minute or hour must not use up the limits.
  icp canister call backend resetLimits "(\"$SMOKE_PROJECT\")" $ICP_ARGS >/dev/null 2>&1
fi

echo "API:  $API"
echo "Key:  $AGORA_KEY"
echo

PASS=0
FAIL=0
TMP=$(mktemp)
trap 'rm -f "$TMP"' EXIT

# req METHOD URL [curl args…] → sets STATUS, BODY, HEADERS
req() {
  local method=$1 url=$2
  shift 2
  STATUS=$(curl -s -o "$TMP" -D "$TMP.h" -w '%{http_code}' -X "$method" "$url" "$@")
  BODY=$(cat "$TMP")
  HEADERS=$(cat "$TMP.h" 2>/dev/null)
  rm -f "$TMP.h"
}

# check NAME EXPECTED_STATUS [JQ_PREDICATE]
check() {
  local name=$1 want=$2 pred=${3:-}
  local ok=1
  [[ "$STATUS" == "$want" ]] || ok=0
  if [[ $ok == 1 && -n "$pred" ]]; then
    jq -e "$pred" >/dev/null 2>&1 <<<"$BODY" || ok=0
  fi
  if [[ $ok == 1 ]]; then
    PASS=$((PASS + 1))
    printf '  PASS  %s\n' "$name"
  else
    FAIL=$((FAIL + 1))
    printf '  FAIL  %s (status %s, want %s%s)\n        body: %s\n' "$name" "$STATUS" "$want" "${pred:+, $pred}" "$BODY"
  fi
}

json=(-H 'Content-Type: application/json')
key=(-H "X-Agora-Key: $AGORA_KEY")

echo "Health & routing"
req GET "$API/health"
check "GET /health" 200 '.ok == true and .service == "agora" and .version == "1"'
grep -qi '^access-control-allow-origin: \*' <<<"$HEADERS" && check "CORS header present" "$STATUS" ||
  { STATUS=missing; check "CORS header present" 200; }
grep -qi '^content-type: application/json; charset=utf-8' <<<"$HEADERS" && check "JSON content type" "$STATUS" ||
  { STATUS=missing; check "JSON content type" 200; }
req GET "$API/nope"
check "unknown route → 404" 404 '.error.code == "not_found"'
req GET "$BASE_URL/"
check "root → 404" 404 '.error.code == "not_found"'
req GET "$API/feedback" "${key[@]}"
check "GET /feedback → 405" 405 '.error.code == "method_not_allowed"'
req OPTIONS "$API/feedback" -H 'Origin: https://example.com' -H 'Access-Control-Request-Method: POST'
# Gateways may answer preflights themselves (the local one returns 200).
if [[ "$STATUS" == 204 || "$STATUS" == 200 ]]; then check "OPTIONS (via gateway) → 2xx" "$STATUS"; else check "OPTIONS (via gateway) → 2xx" 204; fi
if [[ -n "${CANISTER_ID:-}" ]]; then
  out=$(icp canister call backend http_request_update \
    '(record { method = "OPTIONS"; url = "/api/v1/feedback"; headers = vec {}; body = blob ""; certificate_version = null })' $ICP_ARGS 2>&1)
  STATUS=$(grep -oE 'status_code = [0-9]+' <<<"$out" | grep -oE '[0-9]+$')
  BODY=""
  check "OPTIONS (canister) → 204" 204
fi

echo "Submission"
req POST "$API/feedback" "${json[@]}" "${key[@]}" \
  -d '{"kind":"bug","message":"The timer resets when the app goes to background.\nSecond line.","name":"Ana","email":"ana@example.com","userId":"user-123","metadata":{"appVersion":"1.4.2","platform":"ios","build":42}}'
check "POST /feedback → 201" 201 '(.id | type == "number") and (.token | test("^agt_[0-9a-f]{48}$")) and .status == "new" and (.createdAt > 1700000000000)'
ID=$(jq -r '.id' <<<"$BODY")
TOKEN=$(jq -r '.token' <<<"$BODY")

req POST "$API/feedback" "${json[@]}" -H "Authorization: Bearer $AGORA_KEY" -d '{"kind":"feature","message":"Dark mode please","title":"Dark mode"}'
check "POST with Bearer key → 201" 201
req POST "$API/feedback?key=$AGORA_KEY" "${json[@]}" -d '{"message":"Key in query string"}'
check "POST with ?key= → 201 (kind defaults)" 201
req POST "$API/feedback" "${json[@]}" -H 'X-Agora-Key: agp_00000000000000000000000000000000' -d '{"kind":"bug","message":"x"}'
check "bad key → 401" 401 '.error.code == "invalid_key"'
req POST "$API/feedback" "${json[@]}" -d '{"kind":"bug","message":"x"}'
check "missing key → 401" 401 '.error.code == "invalid_key"'
req POST "$API/feedback" "${json[@]}" "${key[@]}" -d '{"kind":"bug","message":'
check "bad JSON → 400" 400 '.error.code == "bad_request"'
req POST "$API/feedback" "${json[@]}" "${key[@]}" --data-binary $'{"message":"\xff\xfe"}'
check "invalid UTF-8 → 400" 400 '.error.code == "bad_request"'
req POST "$API/feedback" "${json[@]}" "${key[@]}" -d '{"kind":"rant","message":"x"}'
check "bad kind → 400" 400 '.error.code == "bad_request" and (.error.message | test("kind"))'
req POST "$API/feedback" "${json[@]}" "${key[@]}" -d '{"kind":"bug","message":"   "}'
check "empty message → 400" 400 '.error.message == "message must be 1–5000 characters"'
long=$(head -c 5001 /dev/zero | tr '\0' 'a')
req POST "$API/feedback" "${json[@]}" "${key[@]}" -d "{\"kind\":\"bug\",\"message\":\"$long\"}"
check "message 5001 chars → 400" 400 '.error.message == "message must be 1–5000 characters"'
req POST "$API/feedback" "${json[@]}" "${key[@]}" -d '{"kind":"bug","message":"x","email":"not-an-email"}'
check "email without @ → 400" 400 '.error.code == "bad_request"'
huge=$(head -c 17000 /dev/zero | tr '\0' 'a')
req POST "$API/feedback" "${json[@]}" "${key[@]}" -d "{\"kind\":\"bug\",\"message\":\"$huge\"}"
check "body > 16 KB → 413" 413 '.error.code == "payload_too_large"'
req POST "$API/feedback" "${json[@]}" "${key[@]}" -d '{"kind":"bug","message":"I am a bot","website":"http://spam.example"}'
check "honeypot → fake 201" 201 '.token | test("^agt_[0-9a-f]{48}$")'
HP_ID=$(jq -r '.id' <<<"$BODY")
HP_TOKEN=$(jq -r '.token' <<<"$BODY")
req GET "$API/feedback/$HP_ID" -H "X-Agora-Token: $HP_TOKEN"
if [[ "$STATUS" == 401 || "$STATUS" == 404 ]]; then check "honeypot stored nothing" "$STATUS"; else check "honeypot stored nothing" 404; fi

echo "Thread"
req GET "$API/feedback/$ID" -H "X-Agora-Token: $TOKEN"
check "GET thread (header) → 200" 200 ".id == $ID and .kind == \"bug\" and .status == \"new\" and .title == \"The timer resets when the app goes to background.\" and (.messages | length) == 0 and (has(\"notes\") | not)"
req GET "$API/feedback/$ID?token=$TOKEN"
check "GET thread (?token=) → 200" 200 ".id == $ID"
req GET "$API/feedback/$ID" -H 'X-Agora-Token: agt_000000000000000000000000000000000000000000000000'
check "wrong token → 401" 401 '.error.code == "invalid_token"'
req GET "$API/feedback/$ID"
check "missing token → 401" 401 '.error.code == "invalid_token"'
req GET "$API/feedback/999999999" -H "X-Agora-Token: $TOKEN"
check "unknown id → 404" 404 '.error.code == "not_found"'
req GET "$API/feedback/abc" -H "X-Agora-Token: $TOKEN"
check "non-numeric id → 404" 404 '.error.code == "not_found"'

echo "Follow-up"
req POST "$API/feedback/$ID/messages" "${json[@]}" -H "X-Agora-Token: $TOKEN" -d '{"body":"Still happening on 1.4.3"}'
check "POST follow-up → 201" 201 '.message.author == "user" and .message.body == "Still happening on 1.4.3" and .message.id == 1'
req POST "$API/feedback/$ID/messages" "${json[@]}" -H 'X-Agora-Token: agt_000000000000000000000000000000000000000000000000' -d '{"body":"x"}'
check "follow-up wrong token → 401" 401 '.error.code == "invalid_token"'
req POST "$API/feedback/$ID/messages" "${json[@]}" -H "X-Agora-Token: $TOKEN" -d '{"body":""}'
check "empty follow-up → 400" 400 '.error.code == "bad_request"'
req GET "$API/feedback/$ID" -H "X-Agora-Token: $TOKEN"
check "thread shows follow-up" 200 '(.messages | length) == 1 and .messages[0].author == "user" and (.updatedAt >= .createdAt)'
for _ in 2 3 4 5 6 7 8 9 10; do
  req POST "$API/feedback/$ID/messages" "${json[@]}" -H "X-Agora-Token: $TOKEN" -d '{"body":"One more detail"}'
done
check "10 messages in a row → 201" 201 '.message.id == 10'
req POST "$API/feedback/$ID/messages" "${json[@]}" -H "X-Agora-Token: $TOKEN" -d '{"body":"One more detail"}'
check "message 11 in a row → 400" 400 '.error.code == "bad_request" and (.error.message | test("At most 10 messages in a row"))'

echo
echo "Result: $PASS passed, $FAIL failed"
echo "Last feedback id: $ID  token: $TOKEN"
[[ $FAIL == 0 ]]

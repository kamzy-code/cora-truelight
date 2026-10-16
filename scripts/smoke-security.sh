#!/usr/bin/env bash
# Security smoke test: proves the protections actually hold on a RUNNING server.
#
#   npm run dev            # in one terminal (MongoDB running too)
#   npm run smoke:security # in another
#
# Run it against a scratch database (MONGODB_DB=cora_scratch npm run dev) — it makes no data changes, but be careful what you point tests at.
# Prints PASS/FAIL per check and exits non-zero if any fail. It signs in with the dev
# passcode (read from the "Dev passcode" comment in .env.local, or $ADMIN_PASSCODE).
# Sign-in attempts are rate limited (5 per 10 minutes per IP), and this script uses 2 — so don't
# run it more than twice in 10 minutes, or restart the dev server to reset the counters.
set -u
B="${BASE_URL:-http://localhost:3000}"
H='Content-Type: application/json'
JAR=$(mktemp); DJAR=$(mktemp); trap 'rm -f "$JAR" "$DJAR"' EXIT
PASS="${ADMIN_PASSCODE:-$(grep "Dev passcode" .env.local 2>/dev/null | sed 's/.*: //')}"
[ -z "$PASS" ] && { echo "No passcode: set ADMIN_PASSCODE or add a 'Dev passcode' comment to .env.local"; exit 2; }

pass=0; fail=0
check() { # description expected actual
  if [ "$2" = "$3" ]; then pass=$((pass+1)); printf "  PASS  %s\n" "$1"
  else fail=$((fail+1)); printf "  FAIL  %s  (expected %s, got %s)\n" "$1" "$2" "$3"; fi
}
code() { curl -s -o /dev/null -w "%{http_code}" "$@"; }

curl -s -o /dev/null -m 5 "$B/api/health" || { echo "Server not reachable at $B — start it with: npm run dev"; exit 2; }

echo "1. Signed out: protected pages redirect to sign-in"
for p in /operator /display /admin /admin/knowledge /admin/settings /admin/team /admin/account; do check "$p -> 307" 307 "$(code "$B$p")"; done

echo "2. Signed out: protected APIs refuse"
for spec in "GET /api/library" "GET /api/audio-files" "GET /api/live-ai/history" "GET /api/admin/announcements" "GET /api/admin/knowledge" "GET /api/admin/reports" "GET /api/admin/health" "GET /api/admin/settings" "GET /api/admin/team"; do
  set -- $spec; check "$1 $2 -> 401" 401 "$(code -X "$1" "$B$2")"; done
for spec in "POST /api/conversations" "POST /api/responses" "POST /api/live-ai/ask" "POST /api/live-ai/speak" "POST /api/admin/announcements" "POST /api/admin/knowledge/sync" "POST /api/admin/display-link" "POST /api/admin/team" "POST /api/admin/account/passcode"; do
  set -- $spec; check "$1 $2 -> 401" 401 "$(code -X "$1" "$B$2" -H "$H" -d '{}')"; done

check "PATCH /api/admin/settings -> 401" 401 "$(code -X PATCH "$B/api/admin/settings" -H "$H" -d '{"voiceEnabled":true}')"

echo "3. Public surface stays open (and hardened)"
check "/ -> 200" 200 "$(code "$B/")"
check "/privacy -> 200" 200 "$(code "$B/privacy")"
check "/admin/login -> 200" 200 "$(code "$B/admin/login")"
check "/api/chat/config -> 200" 200 "$(code "$B/api/chat/config")"
check "security header X-Frame-Options: DENY" "DENY" "$(curl -sI "$B/" | tr -d '\r' | awk -F': ' 'tolower($1)=="x-frame-options"{print $2}')"
check "API responses are no-store" "no-store" "$(curl -sI "$B/api/chat/config" | tr -d '\r' | awk -F': ' 'tolower($1)=="cache-control"{print $2}')"

echo "4. Public chat input checks (no AI/voice credits are used)"
check "empty question -> 400" 400 "$(code -X POST "$B/api/chat/ask" -H "$H" -d '{"question":""}')"
check "501-char question -> 400" 400 "$(code -X POST "$B/api/chat/ask" -H "$H" -d "{\"question\":\"$(printf 'a%.0s' $(seq 1 501))\"}")"
check "speak with a forged token -> 403" 403 "$(code -X POST "$B/api/chat/speak" -H "$H" -d '{"text":"free speech please","token":"forged"}')"
check "visitor cookie is HttpOnly" 1 "$(curl -s -D - -o /dev/null "$B/api/chat/history" | grep -ci 'set-cookie: cora_vid=.*httponly')"

echo "5. Sign-in"
check "wrong passcode -> 401" 401 "$(code -X POST "$B/api/admin/auth/passcode" -H "$H" -d '{"passcode":"definitely-not-it"}')"
check "right passcode -> 200" 200 "$(code -c "$JAR" -X POST "$B/api/admin/auth/passcode" -H "$H" -d "{\"passcode\":\"$PASS\"}")"
check "session cookie is HttpOnly" 1 "$(grep -c '^#HttpOnly_.*cora_admin' "$JAR")"

echo "6. Signed in as admin"
for p in /operator /display /admin /admin/knowledge /admin/announcements /admin/reports /admin/events /admin/settings /admin/team; do check "$p -> 200" 200 "$(code -b "$JAR" "$B$p")"; done
check "GET /api/library -> 200" 200 "$(code -b "$JAR" "$B/api/library")"
check "GET /api/admin/health -> 200" 200 "$(code -b "$JAR" "$B/api/admin/health")"
check "GET /api/admin/settings -> 200" 200 "$(code -b "$JAR" "$B/api/admin/settings")"
check "GET /api/admin/team -> 200" 200 "$(code -b "$JAR" "$B/api/admin/team")"
check "cross-origin PATCH settings with a valid cookie -> 403" 403 "$(code -b "$JAR" -X PATCH "$B/api/admin/settings" -H "$H" -H "Origin: https://evil.example" -d '{"voiceEnabled":false}')"

echo "7. Cross-site request protection"
check "cross-origin POST with a valid cookie -> 403" 403 "$(code -b "$JAR" -X POST "$B/api/admin/display-link" -H 'Origin: https://evil.example')"
check "same-origin POST -> 200" 200 "$(code -b "$JAR" -X POST "$B/api/admin/display-link" -H "Origin: $B")"

echo "8. Display link is view-only"
URL=$(curl -s -b "$JAR" -X POST "$B/api/admin/display-link" -H "Origin: $B" | sed -n 's/.*"url":"\([^"]*\)".*/\1/p')
check "token URL redirects (cookie set)" 307 "$(code -c "$DJAR" "$URL")"
check "display cookie opens /display" 200 "$(code -b "$DJAR" "$B/display")"
check "display cookie reads GET /api/library" 200 "$(code -b "$DJAR" "$B/api/library")"
check "display cookie CANNOT open /operator" 307 "$(code -b "$DJAR" "$B/operator")"
check "display cookie CANNOT open /admin" 307 "$(code -b "$DJAR" "$B/admin")"
check "display cookie CANNOT list audio files" 401 "$(code -b "$DJAR" "$B/api/audio-files")"
check "display cookie CANNOT write conversations" 401 "$(code -b "$DJAR" -X POST "$B/api/conversations" -H "$H" -d '{}')"
check "forged display token is ignored" 307 "$(code "$B/display?token=abc.def")"

echo "9. Sign out"
check "logout -> 200" 200 "$(code -b "$JAR" -c "$JAR" -X POST "$B/api/admin/auth/logout" -H "Origin: $B")"
check "after logout /operator -> 307" 307 "$(code -b "$JAR" "$B/operator")"

echo; echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ]

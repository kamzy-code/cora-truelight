# CORA runbook

How CORA is deployed, operated, and run on event day. Written for the person who
keeps it running — you shouldn't need to read the code.

## 1. What runs where

| Surface | Who uses it | Where it runs | Needs internet? |
|---|---|---|---|
| **Public chat** (`/`) | Anyone | Vercel (or any Node host) | Yes |
| **Admin** (`/admin`) | Truelight staff | Same app, behind sign-in | Yes (Google) |
| **Operator console + stage display** (`/operator`, `/display`) | Event operator | **The event laptop**, local MongoDB, passcode sign-in | **No** — prerecorded mode is fully offline |

The prerecorded library is the backup that never depends on the internet. The public chat and the live-AI
console degrade gracefully when providers are down or over budget (see §5).

## 2. First deployment (public app on Vercel)

1. **Accounts/services** (all have free tiers): MongoDB Atlas (app data), Turso (conversation memory + vector
   index — libSQL), Upstash Redis (shared rate limits), Cloudflare Turnstile (human check), Google Cloud OAuth
   client (admin sign-in), GitHub (the sync workflow).
2. **Vercel project** from this repo. Set the environment variables in §3. `APP_URL` must be the final public URL.
3. **First admin**: from a trusted machine pointed at the production database run
   `npm run admin:create-user -- --name "Your Name" --username yourname --role admin` — it prints a generated passcode **once**.
   Sign in with it, then add everyone else on the admin **Team** page (each person gets their own passcode and shows up by name
   in the activity log). Optionally add Google sign-in: authorised redirect URI =
   `{APP_URL}/api/admin/auth/google/callback`; Team members with a Google email can then use it, and `ADMIN_ALLOWLIST`
   (`email:admin` / `email:editor`) remains as an environment-level fallback.
4. **Embeddings**: set `KB_EMBEDDER=openrouter` (the local embedder needs a long-running server, not serverless).
   Run once from a trusted machine: `npm run knowledge:sync -- --rebuild`.
5. **Recalibrate retrieval** for the embedder you chose: `npm run knowledge:calibrate`, then set `KB_MIN_SCORE`
   to its suggestion. (Scores are model-specific: local ≈ 0.62, hosted ≈ 0.3.)
6. **GitHub**: add the secrets/variables listed at the top of `.github/workflows/knowledge-sync.yml`.
   To let the admin "Sync now" button work, set `SYNC_GITHUB_REPO=owner/cora` and `SYNC_GITHUB_TOKEN` (a fine-grained
   token that can only trigger workflows on that repo).
7. Check `/admin` → **System checks**: everything should read *ok*. Check `/api/health` returns `{"status":"ok"}`
   and point your uptime monitor at it.
8. Smoke test: ask the chat an event question; sign in to `/admin`; publish and archive a test announcement.

**Do not enable public voice yet** — see §6.

## 3. Environment variables

Copy `.env.example` (it is fully commented). The ones that matter operationally:

| Variable | Purpose |
|---|---|
| `SESSION_SECRET`, `VISITOR_COOKIE_SECRET` | Sign admin sessions / visitor cookies. **Required in production**, long random strings, different from each other. |
| `APP_URL` | Public origin; pins OAuth redirect URIs. |
| `GOOGLE_CLIENT_ID/SECRET`, `ADMIN_ALLOWLIST` | Who can sign in, and as what (`admin` = everything, `editor` = knowledge/announcements/reports). |
| `ADMIN_PASSCODE_HASH` | The single **shared** passcode for the offline event laptop (works with no database). Create with `npm run admin:hash-passcode -- "<12+ chars>"`. Day-to-day staff should use personal Team accounts instead. |
| `OPENROUTER_API_KEY`, `LIVE_AI_MODEL` | The chat model. A small paid model costs a fraction of a cent per answer. |
| `MONGODB_URI/DB` | Announcements, reports, audit log, prerecorded library, sync status (`INGEST_MANIFEST=mongo`). |
| `MEMORY_DB_URL/TOKEN`, `KB_VECTOR_URL/TOKEN` | Hosted libSQL (Turso) for conversations and the knowledge index. Blank = local files. |
| `KB_EMBEDDER`, `KB_EMBED_MODEL`, `KB_MIN_SCORE` | Embeddings and the "is this in the knowledge base?" threshold. |
| `UPSTASH_REDIS_REST_URL/TOKEN` | Shared rate limits and spend counters (without it, limits are per-instance). |
| `TURNSTILE_SITE_KEY/SECRET_KEY` | Human check. Required for public voice in production. |
| `RATE_*`, `BUDGET_*` | Tune limits and spend ceilings without code. |
| `PUBLIC_VOICE_ENABLED` | The **starting default** for public voice (off). Once an admin changes it in *Settings*, the Settings value wins. |
| `CORA_MAINTENANCE_MODE` | `true` **forces** maintenance on — an admin cannot switch it off in Settings (a break-glass lock). Otherwise maintenance is a Settings switch. |
| `CHAT_RETENTION_DAYS` | How long conversations are kept (default 30). Shown on `/privacy`. |

Never commit `.env.local`. Rotate a secret by changing it in Vercel and redeploying; rotating `SESSION_SECRET`
signs everyone out, rotating `VISITOR_COOKIE_SECRET` makes visitors start fresh conversations.

## 4. Routine operation

- **A schedule or venue changed** → Admin → *Announcements* → write it (include the date, e.g. "On Wednesday,
  November 11, the evening session starts at 6:00 PM") → *Publish now*. CORA uses it within seconds and it
  overrides older information. Set an expiry if it's temporary; *Archive* when it no longer applies.
- **Website content changed** → the nightly sync picks it up; for immediate effect use Admin → *Knowledge* → *Sync now*.
- **Staff-verified facts** (event details that must be right) live in `knowledge/reviewed/*.md` in this repo; edit via
  pull request. They outrank anything extracted from the website.
  - **Only Markdown (`.md`) files are read from `knowledge/`.** Have a Word/PDF guide? Convert it to Markdown (keep the wording; one `##` heading per topic/question, plus a short header with `title`, `url`, `priority: reviewed`) and put it in `knowledge/reviewed/`; keep the original in `knowledge/originals/` for reference (it is not read).
  - **Never put knowledge in `src/`** (that's code) and don't rely on `data/` for production: it is gitignored, so the nightly GitHub sync can't see it. A source whose folder is missing on a machine is left out of that run and its documents are preserved — but nothing new from `data/` can enter production through CI.
- **Reports** → Admin → *Reports*: read what was flagged, fix the cause at the source, mark reviewed.
- **Wrong or stale answer** → check *Knowledge* for sync problems; check the answer's source with
  `npm run eval:chat` after changes (8 live checks for grounding and safety).
- **Voice, maintenance, spend limits** → Admin → *Settings* (admins only). Switches apply within seconds, no redeploy; every change is in the activity log. Use **Maintenance mode** if something is wrong; the event runtime keeps working.
- **Who can sign in** → Admin → *Team* (admins only): add people (a generated passcode is shown once), change roles, reset a passcode, deactivate. Deactivating or demoting takes effect on their very next request. You can't demote/deactivate yourself, and the last active admin can't be removed. People change their own passcode under their account (top right).
- **Display screen (projector/OBS)** → Admin → *Event tools* → *Generate display link* (view-only, 30 days). Treat it like a password.

## 5. Degradation: what visitors see

| Situation | Behaviour |
|---|---|
| Voice credits/limits reached, or voice disabled | Chat continues as **text only**. |
| Daily AI request cap reached, or maintenance mode is on (Settings, or forced by `CORA_MAINTENANCE_MODE=true`) | Public page shows a **fallback panel** with the website, Telegram and contact links. |
| Visitor sends too fast | Friendly "please wait" with a retry time. |
| A source fails to sync | Existing knowledge is **kept**; the failure shows in Admin → *Knowledge*. |
| Mongo unreachable | Chat still answers; announcements fall back to the last known list; admin pages show a notice. |

## 6. Enabling public voice (after the ElevenLabs upgrade)

Voice draws from the **same credit pool** the on-stage event mode uses. Before switching it on:
1. Upgrade the ElevenLabs plan; confirm its concurrency limit and that the cloned voice may be used commercially.
2. Set `BUDGET_TTS_MONTHLY_CHARS` and `BUDGET_STT_MONTHLY_REQUESTS` so a **reserve for event week stays untouched**.
3. Configure Turnstile (voice stays off in production without it).
4. Admin → *Settings* → switch **Public voice** on (no redeploy). Watch the Overview *Service* card and the usage figures on Settings; at the cap, voice pauses by itself. Switch it off the same way.

## 7. Event-day checklist (WCC, Nov 11–15)

**A week before:** confirm `knowledge/reviewed/wcc-2026.md` against the organisers' final details (times, venue,
speakers, contacts, map pin — the directions link currently uses the venue *address*); run a sync; run
`npm run eval:chat`; rehearse publishing an announcement and a maintenance-mode switch.

**The day before:** on the event laptop start local MongoDB and the app, sign in with the passcode **while online
is not required**, open `/operator` and `/display`, play a prerecorded response end-to-end through the sound system.
Sessions last 8 hours — sign in on the day, don't rely on yesterday's session.

**During:** operator uses prerecorded responses or the human-approved live-AI mode. If AI/voice misbehaves, stop and
fall back to prerecorded — it needs nothing external. For the public chat, announce changes via *Announcements*.

**Rollback:** redeploy the previous Vercel deployment; flip `CORA_MAINTENANCE_MODE=true` if the public chat must pause.

## 8. Optional: sync when the website changes

In the **website repo**, add a workflow that fires on push to its main branch:

```yaml
- run: >
    curl -sS -X POST -H "Authorization: Bearer ${{ secrets.CORA_DISPATCH_TOKEN }}"
    -H "Accept: application/vnd.github+json"
    https://api.github.com/repos/OWNER/CORA_REPO/dispatches -d '{"event_type":"knowledge-sync"}'
```

## 9. Privacy & security notes

- Conversations are kept `CHAT_RETENTION_DAYS` (nightly purge); visitors can delete theirs with **Clear**. No audio is ever stored.
- Review the wording on `/privacy` with the team before launch.
- Rate limiting identifies callers by IP via platform headers (reliable on Vercel). Behind your own proxy, make sure it overwrites `X-Forwarded-For`.
- Logs are structured and redact secrets; never log request bodies or cookies.

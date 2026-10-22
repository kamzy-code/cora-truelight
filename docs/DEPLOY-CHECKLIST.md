# Deploy checklist — Vercel, text-only launch

Tick these off in order. Target: **public text chat live**, voice **off**. Details behind each step are in
`docs/RUNBOOK.md`; every variable is in `.env.production.example`. First pass: roughly 2–3 hours.

> **Why voice is off at launch:** public voice needs (1) the ElevenLabs upgrade and (2) Cloudflare Turnstile — in
> production CORA refuses voice without a human check. Text chat works without Turnstile, protected by rate limits
> and spend caps. The **event runtime** (operator voice on the event laptop) is unaffected by any of this.

## 0 · Already done in the code
- [x] History scanned: no secrets in 36 commits · `.env*` is gitignored
- [x] 60-second limit on the chat/speak/transcribe routes · Node ≥ 22 pinned
- [x] 153 unit tests, type-check, lint and a production build pass

## 1 · Put the code on GitHub  (needs your OK — publishes the code)
- [ ] Create a **private** repo and push:
  `gh repo create kamzy-code/cora-truelight --private --source=. --remote=origin --push`
  *(or, if you prefer: create it on github.com, then `git remote add origin <url> && git push -u origin main`)*
- [ ] Private is right: the plan/docs describe the website repo's exposed credentials (no values, but don't advertise it).

## 2 · Create the free accounts / services
- [ ] **MongoDB Atlas** (M0): create a DB user (Database Access); Network Access → allow `0.0.0.0/0` (Vercel has no fixed IPs — rely on a long password); copy the `mongodb+srv://` string
  - In the string, replace **both** placeholders **including their angle brackets**: `mongodb+srv://<username>:<db_password>@…` → `mongodb+srv://realuser:realpassword@…`. The username is the *Database Access* user, not your Atlas login or the cluster name. Special characters in the password (`@ : / ? # %`) must be percent-encoded (or pick a password with letters/digits only).
  - A network change takes a minute or two to apply. `bad auth` = reached Atlas but the user/password is wrong; a timeout = network access.
- [ ] **Turso**: create **two** databases (memory, vectors); copy both `libsql://…` URLs and create a token for each
- [ ] **Upstash Redis**: copy REST URL + token
- [ ] Add credit to **OpenRouter** — **required**: a balance of $0 returns HTTP 402 and CORA cannot answer anyone. $5–10 covers thousands of answers (a full day of heavy testing here cost about $0.15)

## 3 · Prepare the data once, from your laptop
Copy `.env.production.example` → `.env.production.local` and fill it in (it's gitignored). Then, in order:
- [ ] Fill every `.env.production.local` value first — in particular `WEBSITE_REPO_PATH` (blank = no website content in the index) and the two secrets. A blank `KB_MIN_SCORE` is safe (falls back to a default) but calibrate anyway
- [ ] Build the knowledge index (hosted embeddings → Turso). **Slow from far away: ~850 passages took ~25 minutes** — safe to leave running; later runs are incremental:
  `npx tsx --env-file=.env.production.local src/knowledge/cli.ts --rebuild`
- [ ] **Calibrate** and put the suggested value in `KB_MIN_SCORE`:
  `npx tsx --env-file=.env.production.local scripts/calibrate-retrieval.ts`
  *(skipping this makes CORA answer "I'm not sure" to everything — hosted scores run lower than local ones)*
- [ ] If Atlas wasn't reachable during the index build, copy the local sync status into Mongo once (avoids a 30-minute re-embed):
  `npx tsx --env-file=.env.production.local scripts/migrate-manifest.ts`
- [ ] Create your admin (prints a passcode **once** — run it in your own terminal so it never lands in a chat or log):
  `npx tsx --env-file=.env.production.local scripts/create-user.ts --name "Your Name" --username yourname --role admin`
- [ ] **Go/no-go gate** — the live checks against the real hosted setup (it deletes its own test conversations afterwards):
  `npx tsx --env-file=.env.production.local scripts/eval-chat.ts`  → every case must pass (currently 22/22)

## 4 · Deploy on Vercel
- [ ] Import the GitHub repo. **Name the project deliberately** — the name becomes the URL (`<name>.vercel.app`) — and pick a region near Atlas/Turso (your website's headers show Cape Town)
- [ ] Settings → Environment Variables → add everything under *Required* and *Recommended* from `.env.production.example` (**Production** only)
- [ ] Deploy. Copy the URL → set `APP_URL` to it → **redeploy**
- [ ] `https://<url>/api/health` returns `{"status":"ok"}`

## 5 · GitHub Actions (nightly sync + purge)
- [ ] Repo → Settings → Secrets/Variables: add those listed at the top of `.github/workflows/knowledge-sync.yml` (`WEBSITE_REPO` = `Chinonso07034941078/Truelight-Glory-House`; the site repo is public so no token needed)
- [ ] Actions → *Knowledge sync* → **Run workflow** once; confirm it goes green
- [ ] (Optional) Vercel env `SYNC_GITHUB_REPO` + `SYNC_GITHUB_TOKEN` so the admin **Sync now** button works

## 6 · Verify on production
- [ ] Chat: WCC times (9:00 AM / 5:00 PM), venue + Maps link, church address, speakers, "Directions please" → both places
- [ ] Reload → conversation persists · **Clear** deletes it · **Report a problem** works
- [ ] `/admin`: sign in with your passcode → Overview **System checks** all *ok* except "Bot protection" and "Admin sign-in/Google" (expected for now)
- [ ] Settings: toggle maintenance on → public page shows the fallback → off again
- [ ] Team: add a colleague → they can sign in; deactivate → they're out immediately
- [ ] Announcements: publish a test one, confirm CORA uses it, archive it
- [ ] Add a free uptime monitor on `/api/health`

## 7 · Later (each independent)
- [ ] **Voice**: ElevenLabs upgrade → set `BUDGET_TTS_*`/`BUDGET_STT_*` with an event-week reserve → create the **Turnstile** widget for your exact `*.vercel.app` hostname → add both keys in Vercel → redeploy → Admin → Settings → **Public voice** on
- [ ] Google sign-in for staff (OAuth redirect: `<APP_URL>/api/admin/auth/google/callback`)
- [ ] A real domain (add it to the Turnstile widget, update `APP_URL` and the Google redirect)
- [ ] Confirm the venue **map pins**; review the **privacy page** wording (and name Cloudflare once Turnstile is on)

## If something goes wrong on launch day
- Public chat misbehaving → Admin → **Settings → Maintenance mode** (visitors get the fallback page with official links)
- Bad deploy → Vercel → Deployments → promote the previous one
- Locked out of admin → `scripts/create-user.ts` with the production env file creates a new admin

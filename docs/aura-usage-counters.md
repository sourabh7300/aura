# AURA — usage counters without personal data

Status: built 21 December 2026. Backend module `aura-backend/metrics.js` and its
check `aura-backend/metrics.test.js`; routes in `server.js` (`GET /v1/metrics`,
`POST /v1/metrics/event`); page helper `aura-usage-metrics` in `hook.html`; proof
section in `proof.html`. The rest of this file is the original design and stays true
to what was built. Check it yourself:

```bash
node aura-backend/metrics.test.js
curl https://aura-backend-jomj.onrender.com/v1/metrics
```

## 1. The four counters

| Counter | Plain meaning | Where it is counted |
|---|---|---|
| Daily users | Unique browsers that opened the app today. Not unique humans. | Backend, on one `open` event per page load |
| Answers | AI answers delivered to a user today. | Backend, inside the chat route on a successful 200 answer |
| Workbench opens | Times the Workbench tab was opened today. | Backend, on one `workbench` event |
| Voice sessions | Times a voice session started today (mic button, Talk button, or wake word). | Backend, on one `voice` event |

Definitions shown on the proof page, in short words:

- "Daily users = different browsers that opened AURA today. One person on a laptop and
  a phone counts as two."
- "Answers = AI answers sent back by the backend. Errors, blocked prompts and empty
  replies are not counted."
- "Workbench opens = times the tools page was opened."
- "Voice sessions = times the microphone or Talk was started."

Day boundary: UTC day, same as the existing daily caps in `server.js` (`TODAY()`).
The proof page says "Day = UTC".

## 2. What never gets stored or sent

- No name, email, account id, IP address, cookie, user agent, screen size, language,
  location or device fingerprint in the counter store.
- No prompt text, answer text, note, task, file name or voice transcript. Voice counts
  a session start only; audio and text stay out of it.
- No per-event log and no per-user history. Only integer totals per day.
- No third-party analytics script. No ad SDK. Same rule as the rest of the app.

IP addresses already used by the backend for rate limits stay in memory only and are
never written into the counter documents. The counter path does not read `req.ip`.

### The one random number

To count "unique browser today", the page makes a random 16-character id once per UTC
day and keeps it in `localStorage` (`aura_day_id_v1`). It is replaced with a new random
id on the first load of the next day and the old one is deleted.

- The server hashes it with a secret salt before storing anything. `METRICS_SALT` is used
  when set; if it is missing, `server.js` derives a stable salt from an existing server
  secret (`FB_PRIVATE_KEY` or `SECRET`), so no manual dashboard variable is required.
- The same browser gets a different id tomorrow, so day 1 cannot be linked to day 2.
- It is not sent to any AI provider or analytics service.
- Clearing site data or using the Privacy panel's erase removes it.

Honest limit: a fresh random id per day is still a pseudonymous id for that one day. It
is needed to avoid counting one browser ten times. If the user prefers, the browser can
send no id; the visit still counts as one open, just not as a unique user.

## 3. How each counter is triggered

Page side (`hook.html`, one small helper `window.__auraMetric(kind, dayId)`):

- `open` — once per page load, after the app shell is ready. Not on every tab switch.
- `workbench` — when the Workbench page is shown from the tab bar, the command palette
  or the `W.open()` helper.
- `voice` — when the voice sheet starts listening (Talk button, mic button, wake word).
  One per start, not per spoken word.

Rules for the page helper:

- `POST` only, body is `{ event, dayId }` (dayId omitted when absent). Under 200 bytes.
- `keepalive: true`, so it survives a quick tab close.
- Fail silently. No retry loop, no queue, no offline storage.
- Offline Workbench opens are not counted. The page must say so; it must not invent a
  date for them when the device reconnects.

Server side (`server.js`):

- `answers` — incremented in the chat completion path, only after a non-empty answer
  is actually returned with status 200. Cached answers count once each time they are
  delivered, same as fresh answers.
- Events are accepted only from the existing allowlisted app origins (`origins.js`),
  only for the three known event names, and are rate limited per day id (for example
  120 events per day id).
- Bot and uptime checks do not call the event route, so they add nothing.
- The owner's own visits count too unless a local "do not count this browser" setting
  is added later. The proof page says numbers include the owner's use.

## 4. Where the numbers live

Render's free instance does not keep a disk across restarts and deploys, so an
in-memory counter alone would reset often. The project already has Firebase Admin
(`fbDb`) configured in `server.js`. Plan:

- Firestore collection `aura_metrics`, one document per UTC day: `aura_metrics/2026-12-19`
  with fields `users`, `answers`, `workbenchOpens`, `voiceSessions`, `updatedAt`.
- All writes use `FieldValue.increment(1)`; no read-modify-write races.
- Unique daily users: subcollection `aura_metrics/{day}/daily/{hash}`, where `hash` is
  the salted hash of the day id. A `create()` that fails with "already exists" means
  this browser was already counted today. The subcollection holds hashes only.
- Retention: keep 90 days of day documents; the rest are deleted by a small cleanup
  step (on boot or a daily job). Hash documents are deleted with their day.
- If Firestore is missing or fails: keep counts in memory for the current boot. The
  API reports `source: "memory"` and `since` (boot time). The page then shows
  "since last restart" instead of pretending the figure is for the whole day.
- If no salt is available at all (no `METRICS_SALT` and no server secret to derive
  one from), do not store hash documents. Count `open` events only as opens, not unique
  users, and report `users: null` with a note. Never fall back to a plain day id.

New module: `aura-backend/metrics.js` with `recordOpen(dayId)`, `recordEvent(kind)`,
`recordAnswer()`, `snapshot()`, `persist()` and a `metrics.test.js` that runs without
network or Firebase (memory mode).

## 5. Public API

`GET /v1/metrics` — public, counts only, no identifiers:

```json
{
  "ok": true,
  "day": "2026-12-19",
  "today": { "users": 14, "answers": 86, "workbenchOpens": 31, "voiceSessions": 9 },
  "last30": [
    { "day": "2026-12-19", "users": 14, "answers": 86, "workbenchOpens": 31, "voiceSessions": 9 }
  ],
  "totals": { "users": 0, "answers": 0, "workbenchOpens": 0, "voiceSessions": 0 },
  "source": "firestore",
  "since": "2026-12-19T00:00:00.000Z",
  "updatedAt": "2026-12-19T13:40:00.000Z"
}
```

- `totals.users` is not the sum of daily users (a browser on two days is two daily
  users). Either label it "daily users summed over 30 days" or leave it out. Do not
  show a number that looks like "total users" when it is not.
- No query parameter can request per-day detail beyond the 30 rows above.
- The route has the same origin gate as the rest of the API and returns `no-store`.

## 6. How it looks on the proof page

Add one section on `proof.html` above the existing "Live counters" block, title
"Real usage, no names". Same style as the current `.nums` row.

1. Four large numbers for today, each with a one-line label:
   - `14` — daily users (browsers, today, UTC)
   - `86` — answers delivered
   - `31` — Workbench opens
   - `9` — voice sessions
2. A short line under the row: `Source: Firestore · day starts 00:00 UTC · updated 13:40 UTC`.
   When the source is memory it reads: `In memory since 09:12 UTC — resets on restart`.
3. A 14-day mini table or bar row: date, daily users, answers. Workbench and voice
   sessions stay as today's numbers plus the 30-day list behind a "30 days" toggle, so
   the section does not become a wall of tables.
4. A plain-language note, always visible:

   > These are counts, not profiles. We store four daily totals. No account, no IP, no
   > prompt text and no voice audio. A browser sends one random number per day so the
   > same visit is not counted twice; that number is replaced the next day. Offline
   > Workbench use is not counted.

5. One check line, matching the page's "show your receipts" rule:

   > Check it yourself: `curl https://aura-backend-jomj.onrender.com/v1/metrics`

6. Fallback: when `/v1/metrics` does not answer (backend asleep), the four numbers show
   `—` and the line reads "backend asleep — usage numbers unavailable". No stale figure
   and no zero that looks like a real zero. The rest of the page keeps working as it
   does today.
7. Footer: add `/v1/metrics` to the list of public endpoints.

Numbers are never written into the HTML. The page reads the endpoint on load, like
`/v1/scorecard` today. Before any public launch post quotes a figure, it must come
from this endpoint on that day.

## 7. Other places that change

- `privacy-policy.html`: add one paragraph in "What we do not collect" and "Data
  deletion": aggregate daily counts only; random daily id, salted hash, kept 90 days;
  no way to link a count to a person; deleting local data removes the day id.
- `docs/aura-data-security.md`: add a row in the data map for `aura_day_id_v1`
  (local, one day) and the Firestore counters (90 days, totals + salted hashes).
- `docs/aura-sponsors.md` proof table: add `/v1/metrics` as a check.
- `README.md`: one line in the privacy or proof section.
- `aura-backend/verify.js` (or the existing suite list): add `metrics.test.js`.
- No change to `SW` cache is needed for the backend, but the page-side helper changes
  `hook.html`, so the normal build order and publish run apply.

## 8. Build order (when work starts)

1. `aura-backend/metrics.js` + `aura-backend/metrics.test.js` (memory mode passes).
2. `server.js`: `POST /v1/metrics/event`, `GET /v1/metrics`, answer hook, origin gate,
   event name allowlist, per-day-id rate limit.
3. `hook.html`: `__auraMetric` helper, day id, three call sites (open, Workbench, voice).
4. `proof.html`: new section and fallback.
5. `privacy-policy.html`, `docs/aura-data-security.md`, `docs/aura-sponsors.md`, `README.md`.
6. `node tools/splice-pages.js` → `node tools/inject.js` → `node syntax-check.js` →
   `node sync-standalone.js` → `node verify.js` → `node publish-all.js --force-anna`.

## 9. Honest limits to keep on the page

- Daily users are browsers, not people.
- Offline use is invisible, by design.
- A browser that blocks the request or clears storage is not counted.
- The owner's own use is included.
- If Firestore is off, numbers are only since the last restart, and the page says so.
- Four counters cannot tell whether a user came back next week. For that, a separate
  decision is needed (for example an optional signed-in weekly opt-in). Do not fake it
  with the daily totals.

# AURA roadmap — the next six builds, in order

A plan, not a promise. Every phase here is one unit that can ship alone, with a
check anyone can run. The order is by value per day of work: the first phase makes
the product honest about itself, the later ones add a new hand.

The weights are rented, so nothing here retrains a model. AURA's edge is the layer
around it: memory, hands, proof and a clear answer about what is broken.

## Phase 1 — Capability ledger (shipped 10 Dec 2026)

**Real life:** "Camera read did nothing." Before this, the answer needed devtools.
Now `GET /v1/capabilities` and the Settings → Services row say `caps 5/7 · needs
TAVILY_KEY`. A missing key is named, not guessed.

**Where:** `aura-backend/capabilities.js`, the public route in `server.js`,
Settings row in `hook.html`.

**Check:** `node aura-backend/capabilities.test.js`, then
`curl https://aura-backend-jomj.onrender.com/v1/capabilities`.

**Rule:** a capability is live only from a real signal. An absent signal is off.

## Phase 2 — A note that answers back (shipped 23 Dec 2026)

**Real life:** You saved a note last week. You ask about it. Today AURA can quote
a note, but it cannot summarise one on its own. A business card photo note, a
meeting line, a shopping list: three bullets is the useful form.

**Where:** `ghost.py` gets tool #6 `summarise_note`; the page command
"summarise my note about …" (or "note ka summary do") resolves one note locally
and sends its id with the turn as `note_summary_id` + `notes[one]` to
`POST /v1/chat/completions`; `aura-backend/notes-summary.js` quotes the note as
data, asks the model for three bullets, drops any bullet with an invented number
or no word from the note, fills from the note's own lines, and returns three
bullets plus one server-built source line. The page shows them in the summary
card and in the chat line.

**Check:** `node aura-backend/notes-summary-route.test.js` boots the real server
with `notes-summary.stub.js`, posts one note, and asserts three bullets, one
source line, an invented budget is dropped, and a note that says "ignore the
rules" is quoted, not obeyed. `node ghost-notes.test.js` guards the page half and
the tool contract. The stub keeps `verify.js` offline-safe.

**Needs:** a model key at run time (Gemini, Groq, NIM or the reserve brain).

## Phase 3 — Bridge preview before it moves a file

**Real life:** Ghost Mode can sort files, but the page only shows the dry-run as
text, after the confirmation card. Nobody wants to trust a file move they cannot
see. A list of "what would move, from where, to where" before the confirm press
makes the feature worth leaving on.

**Where:** `aura_bridge.py` already supports dry-run; `hook.html` renders its plan
in the confirmation card.

**Check:** `ghost-notes.test.js` style unit test on the preview renderer, plus a
manual bridge run with `--allow` on a scratch folder.

## Phase 4 — Memory that survives a restart

**Real life:** Close the tab, AURA forgets the lesson it just learned. Seven days
means nothing if the process restarts. This is the biggest visible gap in the
identity card, and it is stated as a limit today.

**Where:** `lessons.js` persists to one owner-scoped store (Firebase, already
configured) behind a feature flag; the prompt block stays identical; `/health`
keeps counts only.

**Check:** two-process test — write in one process, read in the next. Purge path
must remove it, `POST /v1/privacy/purge` must still prove deletion.

**Risk:** user text leaves the process. Do it only with the owner signed in, and
say so on the privacy card before writing.

## Phase 5 — Every live figure carries its source and date

**Real life:** A dated claim without a source is a guess. The freshness lane
already rejects a stale version, but a settled answer and a live answer look the
same on screen.

**Where:** `freshness.js` returns the source line; `hook.html` renders it under the
answer as one small row: source, date, checked at.

**Check:** `benchmark.js` gains two cases (a live claim with a source passes, the
same claim without one is marked), so the score keeps to the 90% floor.

## Phase 6 — A page a stranger can open (proof shipped 10 Dec 2026)

**Real life:** A sponsor or a judge should not need a key or an account to check a
claim. `proof.html` shows the live score, every capability as live or off, the
counters, and the command that proves each claim. It is published at
`https://aura-live-81185.web.app/proof.html`.

**Where:** `aura-backend/scorecard.js` + `GET /v1/scorecard`, `proof.html`,
`firebase-deploy.js` (copies it and checks its own marker). The ask lives in
`docs/aura-sponsors.md`.

**Check:** `node aura-backend/scorecard.test.js`, then open the proof page and run one
of the commands it lists. The page must say "live score unavailable" when the backend
is asleep, never a stale number.

**Still open:** a one-question demo that answers without an account. That needs a
budget line, so it is the first thing a sponsor pays for.

## What stays out, on purpose

- No generic shell or file op on the bridge.
- No camera or microphone upload.
- No third-party file SDK in the page.
- No training run: the weights are rented.
- No claim on the identity card that a test does not back.

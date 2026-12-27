[![Live Demo](https://img.shields.io/badge/LIVE_DEMO-verified_working-00d4aa?style=for-the-badge&logo=googlechrome&logoColor=white)](https://sourabh7300.github.io/aura/aura.html)
[![Microsoft Store](https://img.shields.io/badge/Microsoft_Store-AURA_Assistant-0078d4?style=for-the-badge&logo=microsoft)](https://apps.microsoft.com/detail/9MTCTX1DBQ4H)
[![License](https://img.shields.io/badge/license-MIT-4caf50?style=for-the-badge)](LICENSE)
[![Sponsor](https://img.shields.io/badge/Sponsor-AURA-ea4aaa?style=for-the-badge&logo=githubsponsors&logoColor=white)](https://github.com/sponsors/sourabh7300)
[![Stars](https://img.shields.io/github/stars/sourabh7300/aura?style=for-the-badge&color=f5a623)](https://github.com/sourabh7300/aura/stargazers)
[![CI](https://github.com/sourabh7300/aura/actions/workflows/ci.yml/badge.svg)](https://github.com/sourabh7300/aura/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/sourabh7300/aura/badge)](https://scorecard.dev/viewer/?uri=github.com/sourabh7300/aura)
[![Release](https://img.shields.io/github/v/release/sourabh7300/aura?style=for-the-badge&color=7b5cff)](https://github.com/sourabh7300/aura/releases/tag/v1.0)

<p align="center"><img src="assets/brand/aura-mark.svg" alt="AURA logo" width="92"></p>

# AURA — Adaptive Universal Reasoning Assistant

**A laptop workspace that reads real files, shows the numbers, and proves where they came from — with live web research, vision, memory and a voice lane in English or Hinglish.**

AURA turns a browser into an intelligent workspace: attach an Excel or CSV file and it computes whole-file totals on the device, filter and export the full table, keep every stored item visible and erasable in one panel, and check that every model id it names is still live on the account behind it. Then ask in English or Hinglish, speak naturally, upload PDFs, generate images, and automate complex tasks through the KRATOS Squad.

## Try it now

| Mode | Link |
|---|---|
| **Windows app** | [AURA Assistant on Microsoft Store](https://apps.microsoft.com/detail/9MTCTX1DBQ4H) |
| **Recommended demo** | [Open AURA](https://sourabh7300.github.io/aura/aura.html) |
| **Standalone demo** | [Open standalone](https://sourabh7300.github.io/aura/) |
| **Source preview** | [Read `aura.html`](aura.html) |

> No API key is needed from visitors. Bring your own hosted backend credentials for private deployment.

## 🚀 30-second demo — the laptop features first

AURA is not a chat window. It is a workspace that reads a real company file, shows the
numbers, and can prove where every number came from.

1. Open the live demo on a laptop.
2. Click `+` and attach an `.xlsx` or `.csv` file. AURA shows a preview table and a
   whole-file digest: sums, means, min, max, distinct values, blank cells, top values, and
   group totals.
3. Ask: `North region me total revenue kitna hai?` The answer quotes the real figure, not
   a guess.
4. Click **Open table** for the full page: filter any column, sort any column, page through
   every row, and export what is filtered as CSV.
5. Open **Settings → Your data** to see how many items are stored on this device, and to
   erase them in one place.
6. Ask for live weather, news, or scores, and the answer is grounded in same-day sources.

## 📊 The spreadsheet lane — real data work on the device

Most assistants take a file, turn it into text, and lose the numbers. This lane keeps
the grid.

| It does | Detail |
|---|---|
| **Reads real formats** | `.xlsx`, `.xlsm`, `.csv`, `.tsv`. The ZIP and XML are parsed in the page itself, so no library is downloaded and the work runs offline. An old binary `.xls` is refused with a plain reason instead of a wrong answer. |
| **Computes before it answers** | Sum, mean, min, max, distinct, blank count and the most common values for each column, plus group totals for up to two text columns across three numeric columns. The answer reads these figures, so a figure cannot be invented. |
| **Finds the header itself** | The header row is detected, so a title row or a blank row above the table does not shift every column. |
| **Shows the grid** | A 6×6 preview sits in the chat card. **Open table** gives the full viewer: filter, sort, page, and **Export filtered CSV**. |
| **Keeps a measured limit** | 60 MB per file on a laptop, 12 MB on a phone. The digest that reaches the model is capped at 14,000 characters, so a 100 MB file cannot flood the prompt. |

Proof, not a promise: `tools/data-lane-check.js` builds a real `.xlsx` in memory (ZIP +
CRC32), reads it back, and checks the digest. It runs in `verify.js` as part of the
`data-lane` suite. Measured on a live file: `North (2), South (2)`, sum `9000`. A 40-row
CSV in the viewer sorted ascending to `600`, descending to `5280`, and filtered to
`South` gave exactly 10 rows.

`tools/data-lane-ui-check.js` proves the same lane in a real browser: it drops a real
CSV on the composer, then checks the preview card, **Open table**, the filter, the sort
and the close (19 checks, runs in `verify.js` as `ui · data lane`, prints SKIPPED when
no Chrome is installed).

![Spreadsheet preview card in the chat](screenshots/data-lane-card.jpg)

![Full table viewer with sort and filter](screenshots/data-lane-table.jpg)

## 🔐 Privacy — one panel, real counts

Settings → **Your data** opens a panel built from what is actually stored in this
browser: one row per store (`aura_*`, `az.*`, caches, session storage), each with a real
item count, plus the two-press erase. The first press arms the button for 4 seconds; the
second press clears the stores, drops the caches and reloads. No timer can erase your
data on its own.

- The file you attach is read in the page. It is not uploaded to a bucket.
- The digest that goes to the model is text only, capped at 14,000 characters.
- Server-side delete is separate and needs a signed-in session.
- The full rules are in [`docs/aura-data-security.md`](docs/aura-data-security.md).

## 💜 Support AURA — the sponsor lane

AURA is free and has **no ads, no tracking pixels and no third-party file SDK**. The
earning lane is sponsorship, not user data.

**GitHub Sponsors is live (17 Dec 2026):** [github.com/sponsors/sourabh7300](https://github.com/sponsors/sourabh7300) — monthly from $5 or a one-time amount.

- **Sponsor on GitHub:** [github.com/sponsors/sourabh7300](https://github.com/sponsors/sourabh7300)
- **Sponsor by email:** [aashoksingh577@gmail.com](mailto:aashoksingh577@gmail.com?subject=AURA%20sponsorship)
- **Sponsor sheet** (tiers, what the money buys, open applications): [`docs/aura-sponsors.md`](docs/aura-sponsors.md)
- **Outreach kit** (who to ask, copy-paste messages, 30-day plan): [`docs/aura-sponsor-outreach.md`](docs/aura-sponsor-outreach.md)
- **Proof page** (live score, capabilities, anonymous usage counts, a one-question demo without an account, and commands): [proof.html](https://aura-live-81185.web.app/proof.html)
- **In the app:** Settings → **Support AURA** names the backers, links the same pages and has share buttons.

Money goes to model keys, hosting and test devices. A sponsor is named in the app and
on this page only after they agree. No user text, camera frame, audio or badge is for sale.

**License:** AURA is open source under the [MIT License](LICENSE) (since 18 Dec 2026).
Anyone can use, modify, share and self-host it, including commercially, if the
copyright and permission notice stay in the copies. The author's hosted backend and
API keys are separate: copies must use their own keys and backend. Third-party
dependencies keep their own MIT/Apache-2.0 licences. The MIT licence makes AURA
eligible for FOSS United Project Grants and the Neon Open Source Program; prepared
form answers are in [`docs/aura-grant-applications.md`](docs/aura-grant-applications.md).

## ✅ Trust, certifications and contributing

The badges at the top are real links, not decoration: CI shows the latest run, and
OpenSSF Scorecard publishes a signed security-health score after each push to
`main`. Earned and pending badges are tracked in
[`docs/aura-certifications.md`](docs/aura-certifications.md). The OpenSSF Best
Practices badge needs one owner login; the ready answers are on that page.

- Contribute: [`CONTRIBUTING.md`](CONTRIBUTING.md) — build steps, test commands, PR rules
- Community: [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)
- Security report: [`SECURITY.md`](SECURITY.md)
- Reach and launch plan: [`docs/aura-reach-plan.md`](docs/aura-reach-plan.md)

## 🔁 Model names, keys and live data — three things that go stale

A hard-coded model id rots in silence: the provider retires it, the call 404s, and the
answer falls to a model nobody chose. So the drift is now a public row.

```bash
curl -s https://aura-backend-jomj.onrender.com/v1/models
```

`GET /v1/models` asks each provider what the key can use, compares that list with the ids
we ship, and names the retired ones. Three states, never two: live, **retired**, and
**not checked** (a failed probe must not slander a working model).

The first live run paid for itself. It found three dead ids in the shipped chains:
`meta-llama/llama-4-scout-17b-16e-instruct`, `gemini-2.5-flash` and `gemini-2.0-flash`.
They are gone, and both lanes now answer `"retired": []` with `"checked": true`.

- `aura-backend/roster.js` — the comparison, pure and keyless. `roster.test.js` holds 15
  checks and runs in `verify.js`.
- `GET /v1/capabilities` — seven capabilities, each live only from a real signal, with the
  env var name it needs. Counts only, never a key.
- `GET /health` — key bank with counts (`keysTotal`, `keysLive`, `dead`), search lane, vision,
  crash count, and the source stamp of the running build.
- Read [`docs/aura-models.md`](docs/aura-models.md) for the whole picture, including what
  cannot be done: the weights are rented, so "train it on today's knowledge" is a live
  search plus a date line, not a training run.


## What AURA can do
- 🧰 **Offline Workbench** — notes, tasks with progress, flashcards, focus timer with daily session count, safe calculator, unit converter, CSV/TSV table reader with CSV export, and Social Radar with a content studio (LinkedIn, X thread, Reel, Instagram, WhatsApp, sponsor pitch). Local tools need no AI key, account or network.
- 💬 **Engaging chat** — copy and speak actions on answers, context-aware follow-up chips on the newest answer, and starter chips for quiz practice and social posts.
- 📊 **Spreadsheet lane** — `.xlsx`, `.csv` and `.tsv` arrive as a table with columns, whole-file totals, means, min/max and category counts computed on the device, so an answer about a company sheet quotes real figures instead of guessing. Full viewer with filter, sort, paging and CSV export
- 🔐 **Privacy panel** — one screen that lists what this browser stores, with real counts and a two-press erase (see [`docs/aura-data-security.md`](docs/aura-data-security.md))
- 🔁 **Model roster check** — `GET /v1/models` names every shipped model id the account no longer offers, so a retired model cannot fail in silence
- 🤖 **Agent mode** — plans, searches the live web, reads sources, self-corrects, answers with citations
- 🧠 **Thinking brain** — evidence-gathering + reasoning with numbered sources on every fact
- 🎙 **Live voice mode (ChatGPT-style)** — one tap on **🎙 VOICE MODE** and you just talk: continuous listening, the answer comes in the language you spoke (Hindi / Hinglish / English), speak over her to interrupt, and the ear reopens itself after every stream timeout
- 🖼 **Vision & imagination** — answers questions about photos and generates images from a description
- 📚 **Document RAG** — uploads your PDFs and answers with file + page citations
- 📝 **Study polls** — timed questions on your topic, with a hint, a step-by-step explanation, a "Next step" on the missed step, and missed topics saved
- 🧵 **Long-term memory** — remembers facts about you across sessions
- ⏰ **Reminders** — time-based tasks with real browser notifications
- ⚡ **KRATOS Squad** — the four-bot command chain with a daily shift engine, driven by the
  backend routes (see below). The in-app **ADMIN tab was removed on 24 Nov 2026**: it was an
  empty shell whose controls had no handlers
- 🤖 **24/7 autopilot** — the squad keeps sweeping, building, shipping and reporting from the *server*, even when nobody has AURA open (see below)
- 🌦 **Live-data lane** — weather / news / scores served from same-day web sources, never stale training data
- 🧩 **Ecosystem OS** — voice-drives the other portfolio apps (Foodora, Lucid)
- 🐍 **Python sandbox** — real in-browser Python with charts, inside the CODE forge
- 🔐 **Zero-key access** — visitors just open the site and talk; all server credentials
  are managed privately by the owner on the hosting dashboard and never appear in this repository.

## ⚡ KRATOS Squad — the bot command chain

> **The ADMIN tab is gone (24 Nov 2026).** Its panel was a shell — the squad grid was four
> static names and none of its buttons (`SEND`, `START AUTOPILOT`, `PAUSE`, `RUN A CYCLE NOW`,
> `SAVE TO DATABASE`) had a handler in the shipped bundle, so nothing on that screen could
> act. Its only entry point needed a staff Google sign-in sheet built from a
> `firebaseWebConfig` the backend no longer serves. The squad itself is unchanged and still
> runs: drive it with the `/v1/squad/*` routes below, with the companion extension, or by
> asking the bots in chat.

Four specialists, one command chain — you talk to them like ZEUS, in **English or Hinglish**,
and you always choose who executes:

| Bot | Dept | What it does |
|---|---|---|
| 👑 **KRATOS** | COMMAND | Takes orders, dispatches the squad, signs the daily report |
| 🛡 **ERLANG** | RELIABILITY | Telecom-grade source sweeps — 19 deterministic checks, zero AI keys |
| ⚔ **ARTHUR** | ENGINEERING | Reads the real source, writes complete edits, dry-run verifies; nothing ships without your "ship" |
| 🔥 **PHOENIX** | KNOWLEDGE | World stamps, daily chat-watch, squad lessons learned |

### 🌅 Daily Shift — the squad works every day

Once per calendar day (first admin page-load), or on demand with **"morning
shift"**, the whole squad runs a real shift:

1. 🛡 ERLANG sweeps her own source (bug tickets for every failed check)
2. ⚔ ARTHUR drafts verified fix-plans for failures (stands by when green)
3. 🔥 PHOENIX stamps the world + watches today's chats for themes
4. 👑 KRATOS signs and files the **DAILY SHIFT REPORT** on your desk

### 🇮🇳 Hinglish-native

The squad parses Roman-Hindi commands and replies in kind — `"sweep chala do"`,
`"kya haal hai"`, `"theek krr"` — with a Hinglish fallback notice when the AI
brain is unreachable. English gets English, Devanagari gets Devanagari.

### 🌦 Live weather / news lane

Time-sensitive questions (`weather / mausam / news / score / aaj ka …`) route
through the backend's `/v1/websearch` lane (Google News RSS + page reads), so
squad answers are grounded in same-day sources — and when a live lane is down,
the bot says so instead of inventing data.

Give the lane a real search API and it answers first from ranked results
instead of headlines. Add **one** of these on the Render service → Environment;
priority is left to right, and with none set the free lanes above still run:

| Env var | Provider | Where |
|---|---|---|
| `TAVILY_API_KEY` | Tavily | tavily.com → API keys |
| `BRAVE_SEARCH_API_KEY` | Brave Search | api.search.brave.com → subscription token |
| `EXA_API_KEY` | Exa | dashboard.exa.ai → API keys |

Keys live only in Render's env; `/health` reports which lane is active
(`search: "tavily" | "brave" | "exa" | "free"`) so you can confirm it took.

### Training v3

Top-tier system training: 10-point Mythos protocol, calibrated Hinglish
few-shot examples, per-bot mastery specs, and conversation memory (the last 6
turns are injected so bots continue threads instead of restarting them).

## 🤖 AUTOPILOT — the squad works 24/7

The daily shift above needs the admin's page open. The **autopilot** does not: it
runs inside the backend (`aura-backend/autonomy.js`) on its own timer, and a cron
workflow pokes it, so the squad keeps working while AURA is closed.

Standing mission (given by the owner): **make AURA Astra-class** — an agent that
plans, uses tools, grounds its claims, heals its own lanes and keeps improving
without being told. That roadmap is a fixed list of missions in the engine; each
one must leave a verifiable sentinel in the shipped file, so completion is
checked, never self-declared.

One cycle = `ERLANG sweep → ARTHUR research + build → PHOENIX world watch → KRATOS report`:

| Dept | Every cycle it does |
|---|---|
| 🛡 **ERLANG** | Deterministic sweep of the *real* system: key bank, admin lane, GitHub lane, durable state, live page HTTP 200 + size, research lane. Zero AI keys. |
| ⚔ **ARTHUR** | Researches the mission on the live web first, then builds the feature **incrementally** — every cycle's work is stored and continued; only a complete, gate-verified feature is ever committed. |
| 🔥 **PHOENIX** | Runs the research digest (real sources, cited) and stamps the world. |
| 👑 **KRATOS** | Signs the report over real data only (it condenses, never invents) and files it. |

### 📤 Push policy — one push per finished feature

Work is **stored, not sprayed**. A feature may take several cycles; the squad keeps
its accumulated edits and continues next cycle, and it pushes **only when the whole
feature is complete and verified** (see the gates below). Small changes never get
individual commits, and a half-finished feature is never committed.

| Mode | Behaviour |
|---|---|
| **BATCH** (default) | Each finished, verified feature is published automatically — one commit per feature. |
| **HOLD** | Finished features wait in the **publish queue** until the owner says *"publish it"* (panel button, or the word in chat) — then they all go together. |

Switch modes from the panel (`📤 PUSH: BATCH/HOLD`) or with `SQUAD_PUBLISH=hold`.
The report always separates **BUILDING:** (stored, not pushed) from
**READY TO PUBLISH** (verified, waiting) and from what actually shipped.

**Ship gates (a build that fails any of these is refused, with the reason recorded):**
source really changed · size drift inside budget · every inline `<script>` block
compiles · no core sentinel removed (`adminTabBtn`, `log`, `q`, `botsCard`,
provenance seal, `</html>`) · no secret/auth/key line in the diff. After a commit,
the live page must serve the new build and contain the mission sentinel — if not,
the exact previous source is committed back (**auto-revert**), and the rollback is
never credited as a ship.

**Budget & honesty:** 6 cycles/day (`SQUAD_CYCLES_PER_DAY`), one mission per cycle, a
feature that never completes inside its batch budget (`SQUAD_MAX_WIP_CYCLES`, default
4) is **parked** with the raw reason and the stored batch kept for review, and when
the whole roadmap is built or parked the squad **pauses and says so**. Failures are
reported raw — the KRATOS report never polishes a broken lane into optimism.

**State & durability:** the squad's memory (in-flight batches, queue, reports,
lessons) lives in Firestore, so a backend restart never loses work and the repo only
ever receives **real feature commits** — no state noise. Without Firestore it falls
back to `squad/autopilot-state.json` in the repo.

### 🔌 Lanes that keep the automation alive (and honest when they die)

An autonomous loop is only as good as its lanes — so every lane now has a fallback
and a **visible** failure reason. `GET /health` reports all of them.

| Lane | How it stays alive |
|---|---|
| ⏱ **Clock** | The backend arms a real repeating timer on boot (`SQUAD_TICK_MINUTES`, default 45) plus one immediate boot cycle, and the cron workflow only has to keep the service awake. `/health → squad.clock` shows `running`, `everyMinutes`, `ticks`, `lastTick` — a dead timer can no longer masquerade as an idle squad. |
| 📄 **Source** | ARTHUR reads the file in three lanes: GitHub source of truth → the **live page** users are served → the file on disk. `/health → squad.sourceLane` names the lane that worked; if all three fail, the cycle reports the reason instead of doing nothing. |
| 🧠 **Brain** | Admin Mistral lane → **every** key in the bank on the best code models (`SQUAD_MODELS`) → reserve brain. On a free tier a request that *reserves* more tokens than the per-minute budget is refused ("Request too large") — so the mission call asks for a thin budget and **shrinks and retries** instead of cooling the whole bank. `/health → brain` shows the last call: `{ok, via, model, status, note}` (redacted, no key material). |
| 🔬 **Research** | Google News RSS → page read (jina) → Wikipedia, no keys. `/health → research` proves it with the live source count and a sample headline. |
| 🧷 **Anchors** | A refused edit (ambiguous find-string) is handed **back to the brain once** with the refusal text, so the corrected edit lands instead of parking the mission after three identical failures. |

The practical recipe: keep `AI_KEY_PRIMARY` fresh, replace any key that answers
`401 Invalid API Key`, watch `/health` — if `brain.ok` is false, its `note` names the
upstream reason (rate limit, too-large request, rejected key). That is why the squad
now says *why* it did nothing instead of just doing nothing.

### 🔑 Key health check

Run `node tools/key-health.js` from `AURA/` to test every configured key right now.
It reads `.env` and `aura-backend/.env`, checks each provider (Groq/Mistral bank,
Gemini vision, Tavily search, Claude, NVIDIA NIM, Brave, Exa), and prints only the
slot label, status, latency and the UTC check time — never the key value. Use
`--local` for env keys only or `--live` for the live backend lanes only. The daily
audit workflow runs `--live`, so a dead, missing or retired lane shows up with a date.
The live check also tests the GitHub token lane (`GH_TOKEN`) and the Claude lane in a
required way: a missing or invalid `GH_TOKEN` (`githubCheck` not `ok`) and a missing
Claude key or workspace fail the run, and the daily audit log line shows `github` and
`claude` status at a glance (`MISSING`, `INVALID`, `NO-WORKSPACE`, `ok`, `on`).
Local `.env` keys can age separately from Render's dashboard env: if local checks fail
but live keys are green, copy the current keys from the hosting dashboard into
`aura-backend/.env` (and `ANTHROPIC_WORKSPACE_ID` for an unscoped Claude key).

**Training brief:** the squad runs on a written charter — the Astra-class GOAL, a
RESEARCH protocol (search → read → cite, never guess), the engineering METHOD
(incremental, anchored, complete code), a hard **SAFETY CHARTER** (only AURA's own
code; never attack/scan/probe/harvest credentials/write malware; refuse and explain
instead), and the PUSH POLICY above. Read it any time with `BotTeam.db()` in the
console or in the AUTOPILOT panel.

Where to watch and control it: the `/v1/squad/state`, `/v1/squad/status` and
`/v1/squad/report` routes (the old **ADMIN → KRATOS SQUAD → AUTOPILOT** panel that used to
draw them was removed on 24 Nov 2026 — see the note above), or ask the bots in Hinglish —
`"autopilot status"`, `"run a cycle now"`, `"stop autopilot"`, `"publish it"`,
`"hold mode"`.

### 🧩 Companion extension (watch on the go)

`extension/` is a small MV3 browser extension: toolbar badge with published-mission
progress, notifications when the squad publishes / queues a feature / pauses itself,
and a **keep-warm** ping so the free-tier backend doesn't sleep. It holds **no
secrets** and every control action deep-links to the admin panel (the extension is a
watch, not a worker — and a browser extension cannot run with the laptop off: the
*server* is what keeps working). Install: `chrome://extensions` → Developer mode →
Load unpacked → `AURA/extension`.

### API surface (all admin-only unless noted)

| Route | Purpose |
|---|---|
| `GET /v1/squad/state` | full autopilot snapshot for the panel |
| `POST /v1/squad/tick` | run one cycle (`force`, `dryRun`, `noAI`, `publishNow`) |
| `POST /v1/squad/autopilot` | start / pause the squad |
| `POST /v1/squad/policy` | switch BATCH ⇄ HOLD |
| `POST /v1/squad/publish` | the owner's word — push the verified queue |
| `GET /v1/squad/beat` | **public** heartbeat: counters only, for the extension |

### Owner setup (once)

| Where | Key | What it does |
|---|---|---|
| Render dashboard | `GH_TOKEN` | lets the squad read + commit her own source (already used by the ARTHUR ship lane) |
| Render dashboard | `SQUAD_TICK_SECRET` | lets the cron workflow ask for a cycle |
| GitHub → Settings → Secrets | `SQUAD_TICK_SECRET` | same value as above (workflow warns clearly if missing) |
| Render dashboard | `SQUAD_AUTOSHIP=0` | optional kill switch — verified edits are held instead of committed |
| Render dashboard | `SQUAD_AUTOPILOT=0` | optional kill switch — disables the server timer entirely |
| Render dashboard | `SQUAD_PUBLISH=hold` | optional — finished features wait in the queue instead of publishing immediately |
| Render dashboard | `SQUAD_CYCLES_PER_DAY` (6) · `SQUAD_MAX_WIP_CYCLES` (4) | optional — daily cycle budget and how long one feature may accumulate |

The squad's state + reports live in `squad/autopilot-state.json` (committed by the
squad itself), so every cycle is auditable in the repo. `git revert`, the
ADMIN dev revert lane and the `v3-squad` baseline tag remain the rollback paths.

## Repository layout

The app ships as one self-contained page plus its companion server module and
deployment kit. Everything needed to run and deploy is inside this repository.

| Path | Purpose |
|---|---|
| `aura.html` | The whole assistant — UI, brains, KRATOS squad, daily shift |
| `index.html` | Brand landing page — hero, features and sponsor strip |
| `proof.html` | Public proof page — live scorecard from `/v1/scorecard`, capabilities, anonymous usage counts from `/v1/metrics` (four daily totals, no personal data) and a one-question demo (`POST /v1/demo/ask`) limited server-side by `DEMO_DAILY_CAP` (default 60/day UTC) and `DEMO_IP_DAILY` (default 1/IP/day UTC) |
| `assets/brand/aura-mark.svg` | Master logo — the source for every icon, favicon and share card |
| `docs/aura-brand.md` | Brand colours and the full logo file list |
| `docs/aura-sponsors.md` | Sponsor tiers and what the money pays for |
| `tools/ui-shell-check.js` | Headless Chrome check for shortcuts, About card and brand favicon |
| `aura-backend/` | Secure AI-key proxy (Render) — chat, websearch, staff brain, mesh |
| `aura-backend/roster.js` | Model drift check — compares the shipped ids with the account's own list (`GET /v1/models`) |
| `tools/data-lane-check.js` | Builds a real `.xlsx` in memory and reads it back — the spreadsheet lane's test, no browser, no key |
| `tools/data-lane-ui-check.js` | Drops a real CSV on the page in headless Chrome and checks the preview card and table viewer |
| `docs/aura-data-security.md` | What stays on the device, what is sent as text, and how erase works |
| `docs/aura-models.md` | Model names, keys and live data — the three things that go stale, and the check for each |
| `aura-backend/autonomy.js` | The 24/7 autopilot engine — mission roadmap, sweep, ship gates, auto-ship, auto-revert, reports |
| `.github/workflows/squad-autopilot.yml` | Cron poke so a cycle still runs when the backend is asleep |
| `extension/` | MV3 companion extension — live badge, notifications, keep-warm |
| `sw.js` | Keep-warm worker — pings the backend every 4 min |
| `aura.test.js`, `user-profile.test.js`, `voice-regress.test.js`, `syntax-check.js` | Regression suites (pure Node, no browser needed) |
| `devserver.js` | Local static server for testing `aura.html` |
| `standalone/index.html` | The same app as one openable file — no server, no build |
| `sync-standalone.js` | Regenerates `standalone/index.html` from `aura.html` (deploy runs it first) |
| `deploy.js` | One-command deploy: sync standalone + push + portfolio mirror + byte-verify |

Current stable baseline: git tag **`v3-squad`** — diff or branch from it for
future squad upgrades.

## Updating

Edit, then run one command from this folder:

```bash
node deploy.js
```

It refreshes `standalone/index.html`, pushes this repo, mirrors the build into
the portfolio repository, and byte-verifies both live sites.

## Dock quick bar

Under the composer there are two buttons on every screen size, because both
features used to be either a bare icon or hidden in a rail that scrolls off a
phone:

* **📎 ATTACH** — a sheet with Photo (camera/gallery), PDF & notes (indexed and
  cited `[file · page]`), and Camera (live scene). Each drives the lane that
  already existed; there is no second implementation to drift.
* **📡 MESH** — opens the mesh panel, shows a green dot and reads `MESH ON`
  while a mesh code is live.

Language mirroring is enforced on every lane, including the secure backend:
Hinglish in → Hinglish out, Devanagari in → Devanagari out, any world language
in → that language out. A backend answer that breaks the rule is rewritten
before it reaches the chat.

---
Designed & hand-built by Sourabh Singh · B.Tech CSE (AI, DevOps & Cloud Automation), JECRC University

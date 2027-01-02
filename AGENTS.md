# AURA — working rules for whoever edits this repo

## The one habit that must not be skipped: a real commit every day

The owner wants his GitHub contribution graph to grow daily. Do **not** create empty
commits; `docs/aura-daily.md` records something true every day (repo build, live
build on `https://sourabh7300.github.io/aura/aura.html`, backend `/health`).

- `.github/workflows/daily-aura.yml` runs at `23 4 * * *` (and on changes to itself)
  and does a real audit each day: repo build vs the build GitHub Pages serves, backend
  `/health` (crashes, key bank live/total, vision, search, push, accounts, squad clock),
  mirror state, plus the aura/offline/voice-mode/syntax suites. It writes one line to
  `docs/aura-daily.md` and a machine snapshot to `docs/aura-status.json`, then fails the
  run if health, the key bank or a suite is red.
- If a day was missed, run the first step of that workflow locally (or add the same line
  by hand) and commit it — one line per day, newest at the bottom.
- Commit as `Sourabh Singh <aashoksingh577@gmail.com>` so it lands on the graph.

## How this app is built

- `hook.html` is the source. `aura.html` is generated: **never edit `aura.html` directly**.
  `inject.js` cuts everything from `<script id="aura-engine-hook">` to `</body>` and appends a
  fresh copy of `hook.html`, so any hand edit below that marker is silently lost on the
  next build.
- The `<script id="aura-pages">` block inside `hook.html` is generated too: it comes from
  `pages-block.html` (tracked). Edit that file, never the block, or
  `tools/splice-pages.js` overwrites you.
- Build tooling is tracked under `tools/` so a fresh clone can build without any scratch
  directory: `tools/splice-pages.js`, `tools/inject.js` and `tools/namecheck.js` (a
  `verify.js` suite). Nothing the build needs may live in `.tmp/`.

### The exact order (run from the repo root, `AURA/`)

1. `node tools/splice-pages.js` — replaces the `aura-pages` block in `hook.html` with
   `pages-block.html`. Prints `pages block replaced A -> B`.
2. `node tools/inject.js` — regenerates `aura.html` from `hook.html`, writes the
   `<meta name="aura-build">` hash, keeps exactly one engine copy.
3. `node syntax-check.js` — parses every inline `<script>` block. Must print
   `checked N inline script block(s) — all parse OK`.
4. `node sync-standalone.js` — copies `aura.html` to `standalone/index.html`. The two
   must stay byte-identical; `verify.js` fails if they are not.
5. `node verify.js` — the deploy gate. Must print `all 138 checks passed`: `node --check`
  on every `aura-backend/*.js`, 36 suites (`aura`, `offline`, `squad`, `voice-mode`,
  `conversation`, `mesh`, `freshness`, `voice-regress`, `user-profile`, `roster-guard`, `quantum`, `copilot`, `ghost-notes`,
   `tools/namecheck.js`, `tools/data-lane-check.js` (the Excel/CSV reader), backend `answer-guard`, `freshness`, `nim-models`, `search-focus`,
   `tavily-keys`, `autonomy-cycle`, `evidence-gate`, `integrations`, `quantum-lane`,
   `control-room`, `bot-desk`, `security`, `keyreport`, `versions`, `origins`, `study`,
   `roster`, `notes-summary`)
   and `build · standalone copy`.

### The built-in Skills library (hook.html `<script id="aura-skills">`)

Inspired by the agent-skills repositories trending on GitHub (Jan 2027, e.g. `mattpocock/skills`),
AURA ships 18 built-in one-tap prompt recipes for study, writing, code, work and language
(`plan`, `explain`, `flashcards`, `quiz`, `summary`, `revise`, `doubt`, `email`, `letter`,
`rewrite`, `caption`, `debug`, `explaincode`, `build`, `resume`, `todo`, `interview`,
`translate`). The module adds a **Skills** tab to the Workbench (`#wbSkillsBtn` /
`#wbSkillsSec`, so `AURA_WORKBENCH.open("skills")` and the voice aliases `"skills"`,
`"skills kholo"` work), plus the Ctrl K palette entry `Open Skills library` (in
`aura.html`'s `cmds()`). Each skill is a local prompt template with one `{x}`
placeholder and a `hint` word. "Use in Chat" (or `/id` from the composer) fills `#inp`,
selects the placeholder text and switches to Chat; typing `/` in `#inp` opens a fixed
slash menu (`#skMenu`) above the composer, filtered as you type, with Arrow keys, Enter/Tab
to complete; `/plan DBMS in 5 days` + Enter (or Send) expands the template and sends it.
Nothing in the module calls `fetch` or any key: the prompt leaves the device only when the
user presses Send, like a typed message. Recent skill ids live in `localStorage` under
`aura_skills_recent_v1`. Public API: `window.AURA_SKILLS = { version, list, categories,
expand, parseSlash, recent, use, open, count }`. The headless check is
`node tools/skills-check.js` (registered in `verify.js` as `ui · built-in skills`).

### The control room's Bots tab

`aura-backend/botdesk.js` is the read model behind `/admin` → Bots: the four-bot
roster (ERLANG sweep, ARTHUR fixes, PHOENIX knowledge, KRATOS report), one row per
open bug that is derived **only** from real signals (health, sweep result, publish
queue, failure log), and "Fixed today" from published ship records plus the journal
that the action routes write. `GET /api/admin/squad` reads it; `POST
/api/admin/squad/run` takes `scan | fix | publish | enable | disable`, needs the
session CSRF header and a same-origin `Origin`, and journals what actually happened.
Never add a finding that is not backed by such a signal, and never report a fix the
lane did not perform — `botdesk.test.js` guards both.

`ADMIN_PASSWORD`/`ADMIN_PASSWORD_HASH` and the Firebase owner token are the only ways
in; a bot button is a normal authenticated write, never a bypass.
6. **CI is offline-safe on purpose.** `.github/workflows/ci.yml` runs only suites that
   read files or start a local express server: no model keys, no outbound calls, so a
   provider outage cannot turn a push red. The network-dependent suites (`integrations`,
   the quantum lanes) stay in `verify.js`, which runs on the machine that holds the keys.
   Before adding a suite to CI, run it with every key variable unset.
7. `node publish-all.js --force-anna` — step 0 reruns `verify.js`, then refreshes the
   standalone copy, rebuilds the Anna bundle and pushes to every destination.

`publish-all.js` does **not** run steps 1–4. Skip them and you publish a stale
`aura.html` — and `verify.js` stays green, because its standalone check compares
`standalone/index.html` to the equally stale `aura.html`. Steps 1–4 are not optional.

### Destinations (all must move together)

- GitHub Pages — `/aura/aura.html` and `/aura.html` (`https://sourabh7300.github.io/aura/`).
- Render backend mirror — served from the PORTFOLIO repo (`sourabh7300.github.io`), not
  from here. `backend already in sync — 28 files identical` is a normal line, not a skip.
- Firebase Hosting — `aura-live-81185.web.app`, built by `firebase-deploy.js` from the
  same `aura.html`, and byte-verified at both live paths.
- Anna — `build-bundle.cjs` bundle via `anna-app`; `--force-anna` cuts a new version.
  A cut lands as `pending_review`: `release` only works after Anna admin approval, so
  "submitted" is not "shipped". Say which one it is.

Green lines to look for in the publish log: `live pages match — both URLs byte-identical`,
`firebase deployed — root + /aura.html match this build`.

The full publish takes about five minutes; log it rather than watching it:

    node publish-all.js --force-anna > .tmp/publish.log 2>&1

`--no-verify` is for emergencies only, and the reason must be written down. Never use it
to get past a failing suite, and never publish at all while a suite is red.

### Commit author

`Sourabh Singh <aashoksingh577@gmail.com>` — every commit, so it lands on the owner's
contribution graph:

    git -c user.name="Sourabh Singh" -c user.email="aashoksingh577@gmail.com" \
        commit --author="Sourabh Singh <aashoksingh577@gmail.com>" -m "..."

## Voice: answers stay silent, explicit features speak through withIntent

The rule, in the owner's words: *"Sirf answer ke waqt chup rahe aur baaki explicit
features (wake word, camera, copilot, reminders) waise hi bolein — bina button wali koi
bhi awaaz nahi aani chahiye."* This is enforced, not advisory.

Every speech path in the app funnels into one engine: the `VOICE` IIFE near the top of
`hook.html` (exposed as `window.AURA_VOICE`). That includes the base app's
`say()`/`speak()` (the ZEUS male voice), module-local speaks, and anything calling
`speechSynthesis.speak` — the engine patches that function.

The gate lives in `say()` and is the only place speech is allowed or refused:

    if(o.force !== true && o.intent !== true && !intentDepth &&
       Date.now() - (window.__auraSpeakAt || 0) > 2000) return false;

So a line may be spoken only when one of these is true:

1. it is inside `withIntent(fn)` — an explicit feature declared itself (`intentDepth`);
2. a real press happened in the last 2000ms — `Speak` or `Test voice` (`#tt`) sets
   `window.__auraSpeakAt`;
3. the caller passed `{ force: true }` — engine-internal use only.

Public entry point for modules: `window.auraSpeakWithIntent(fn)`.

    window.auraSpeakWithIntent(function(){
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    });

`withIntent` is synchronous on purpose. Wrap the speak call itself, not the async work
that produces the text: once a promise resolves the counter has already dropped back to
zero and the line is refused.

Wrapped today, and these must keep speaking: wake-word replies, timers and alarms, camera
talk-back, co-pilot `copSay`/`copSpeak`, reminders, the mesh "speak" order, the ghost
confirmation card, the diagnostics card, and the Speak button's own `speakText`.

Must stay silent — never wrap these: the chat reply watcher, the quantum lane's
`finalText`, the docs `reply(entry)`, and any other "the answer is ready" path. If an
answer becomes audible, the bug is a missing gate, not a missing wrap; do not fix it by
stamping `__auraSpeakAt`.

Never:

- add an explicit speech feature without `withIntent` — it will be dropped with no error,
  which reads to the user as "the feature is broken";
- stamp `window.__auraSpeakAt` inside a module to slip past the gate;
- widen the 2000ms window — it is a press-freshness check, not a speech budget;
- call `nativeSpeak` or speak outside the engine to bypass it.

Measure, don't guess:

    AURA_VOICE.state()   // { supported, voices, spoken, dropped, lastError, muted, ... }

`spoken` only increments when an utterance is really queued. The headless probe:

    node .tmp/cdp-shot.js "http://127.0.0.1:8792/AURA/aura.html" 1280 900 \
      .tmp/voice-intent.png 4500 .tmp/voice-intent.expr.js

Expected: a plain chat `say()` returns `false` with `spokenDelta 0`; the same call
inside `auraSpeakWithIntent` returns `true` with `spokenDelta 1`; a raw module
`speechSynthesis.speak` is blocked (`0`); the wrapped one passes (`1`); a fresh press
passes (`1`); a press three seconds old is refused (`false`, `0`).

## Voice accent: one language, one voice (10 Dec 2026)

Owner report: "speaking accent bakwaas hai, har language ke hisaab se badalna chahiye".
The old chooser knew two languages (`hi`, `en`) and ended on `list[0]`, so a Tamil or
Spanish answer was read by an English voice.

- `VOICE` near the top of `hook.html` holds `LANGS`: every language names the voice
  families installed for it, then its language tags and its speaking rate.
- The language of a line comes from the script first (Devanagari, Bengali, Gurmukhi,
  Gujarati, Tamil, Telugu, Kannada, Malayalam, Arabic, Hebrew, Thai, Greek, Cyrillic,
  kana, Hangul, Han), then from common Latin-script words, then from the owner choice
  (`localStorage.aura_voice_lang`, set through `AURA_VOICE.setLang("ta")`), then English.
- A language with no installed voice keeps its own tag and gets no wrong mouth: `pick()`
  returns null instead of an English voice for a non-English language.
- Hinglish needs two Latin markers, not three ("bhai yeh theek hai" has two), and the
  Hindi marker list carries the short glue words (`ki ke ka ko pe bhi yeh woh`) that make
  a real Hinglish line count. Other languages keep the three-word bar, because one of
  their common words (`hay`, `est`) also appears in English.
- `pick()` asks the accent tag list (`pref`) before the voice names, so an installed
  `en-IN` voice (Heera) beats an `en-US` one (Zira) that Windows happens to list first.
  A female voice of the same tag wins. The name list is now only the fallback for tags
  that do not match.
- `pick()` prefers a female voice of the language over a male one that is listed first:
  on a plain Windows box David, Mark, Zira are in install order, and AURA used to answer
  as a man. `nearest()` gives Hinglish an `en-IN` voice when the device has one and the
  line is Roman letters; Devanagari keeps its own tag and waits for a Hindi voice.
- `parts()` cuts at sentence ends, not every 220 characters, so the read has a natural
  fall. `rateFor()` uses the language's own rate plus `aura_voice_rate` when set.

## Knowledge lane: answered only when asked (10 Dec 2026)

Owner report: "koi bhi baat par IdeaVeda wala startup bina bole dene lagta hai … koi word
pakad leta hai". One shared word was enough: "what is solar energy", "gym membership cost
in delhi", "solar panel price" and "best coaching for upsc" all returned a business model
instead of the answer.

- `answer()` in `aura-backend/knowledge.js` now needs business intent: a business noun
  (`INTENT_RE`), a cost question that is not about a thing you buy (`CONSUMER_RE`), a
  straight "<idea> in <city>" ask, or a named scheme.
- A named scheme (Mudra, PMEGP, CGTMSE, NABARD, Stand-Up, Surya Ghar, PMFME, Startup
  India) still answers on its own, because the name is the question.
- Everything else returns null, and the normal brain answers. The regression tests for
  the six common false positives live in `knowledge.test.js`.

## Chat deadline: a turn always ends (10 Dec 2026)

Owner report: "ek time ke baad reply dena band kar deti hai". Three causes, three fixes:

1. `POST /v1/chat/completions` holds a 50s guard (180s when the request streams). It
   closes the turn with `504` and a readable line, and the patched `res.json` drops any
   later write, so a half-finished answer cannot collide with it.
   `chat-deadline.test.js` drives this for real: a stub upstream that never answers,
   then checks the client gets one complete `504` JSON body, the socket closes, and the
   server still answers `/health` and the next turn. `CHAT_DEADLINE_MS` /
   `CHAT_STREAM_DEADLINE_MS` shorten the timer so the same path runs in ~4s
   (`CHAT_DEADLINE_MS=1500 node chat-deadline.test.js`); leave them unset in production.
2. The page gives a text turn 26s per attempt (70s for a file) instead of 45s, so the
   retry lands while the visitor is still waiting. A `504` shows a plain retry line, not
   "engine unreachable".
3. `history` keeps 16 turns and is also capped at 9000 characters, so turn twenty does
   not send a 60 KB body that the provider answers in 30s+.

## Study polls: ask, time, grade, explain (11 Dec 2026)

Owner ask: AURA should run its own polls, take a learner deep into a topic, use them for
practice, and explain every small step when the learner is stuck.

- `aura-backend/study.js` is pure (no network). It reads "quiz me on X, college level"
  into a topic and a level (`school` 90s, `college` 75s, `PhD` 120s), checks the model's
  JSON poll (four different options, one answer index, a real explanation), and opens it
  with a timer for the level.
- The model writes the question; the answer key stays here. An explanation that argues
  with itself ("550? Wait — ...") is rejected by `parsePoll` and the retry asks for the
  clean reason only, so a rambling working-out never reaches a learner. A reply of
  `1-4` / `A-D` is graded against the stored key, never by a model. `grade()` records the seconds taken
  and marks an answer past the timer as late; the key never reaches the page text.
- `hint` gives one nudge (max two) without naming the option. `samjhao` gives a slow
  step-by-step explanation of the open poll or the last answer. `easy` opens the same
  topic one level down. `aur ek` / `ek aur` asks another on the same topic.
- A confused learner ("samajh nahi aaya", "stuck", "confusing") with a question in
  hand gets the slow explanation; with nothing in hand, one small poll one level down
  with a lead line ("Let's make it concrete..."). A learning goal ("practice",
  "revision", "exam") starts a poll on the named topic. `coachPoll()` holds that rule.
- The page's reply watcher (`watchReplies` in `hook.html`) must skip a span that holds
  a `.study` card. It writes the raw reply into the newest bubble, and without the
  guard it wiped every card a second after it appeared.
- A wrong result carries a "Practice missed step" chip. It sends `next step`, and the lane asks
  one new poll whose prompt holds the missed explanation as `TEST THIS EXACT STEP: ...`,
  so the question tests the step that was missed (`nextStepAsk()`, short asks only).
- The explain prompt asks for 3 to 5 steps of one short sentence each, then a
  "Why the other options are wrong" block with one "Wrong:" line per option (12 Dec:
  the live model wrote five long paragraphs with bullets inside one step). The page
  takes every dash form after "Step N", joins the lines under a step into that row, and
  keeps a closing question or a "Wrong:" line in the tail. Model `**bold**` and `#`
  marks are stripped on the server for every client.
- "samjhao" comes back as "Explain · concept" plus numbered steps (the server writes
  the header, the model writes the steps), so the page paints a step card with one row
  per step and a "Next question" chip.
- After the answer the page offers all three: "samjhao", "easy", "aur ek". A right
  answer clears the misses on that topic; `weak()` feeds the missed topics into the next
  poll prompt, so practice follows the learner.
- The page paints the same text as a card (`studyPaint` in `aura.html`): level chip,
  live timer bar, one row per option (click sends `2`), and the follow-up chips. The
  server text stays the source, so history and every other client still read it. A
  click never reveals the key; the server grades. `tools/study-card-check.js` boots
  headless Chrome over CDP and feeds the exact server text through `addMsg()`: it
    asserts four cards (poll, hint, explain, result), four option rows, the timer read
  from `Time: N seconds`, the click payload, the chips, the explain step rows and its
  "Next question" chip, the wrong card's "Next step" chip, and that plain text stays
    plain (31 checks, runs in `verify.js` as `ui · study cards`, prints SKIPPED when no Chrome
  is installed). `--shot screenshots/study-cards.jpg` saves the README picture from the
  same page: a fresh poll plus the marked result, no tour panel and no picked row.
- The spreadsheet lane has the same pair of checks. `tools/data-lane-check.js` proves the
  parser with no browser. `tools/data-lane-ui-check.js` boots headless Chrome over CDP,
  drops a real CSV on `#card` through the page's own drop handler, and checks the preview
  card, the whole-file figures, **Open table**, the filter, the sort and the close
  (19 checks, runs in `verify.js` as `ui · data lane`, prints SKIPPED when no Chrome is
  installed). `--shot screenshots/data-lane-card.jpg` and
  `--shot-table screenshots/data-lane-table.jpg` save the two README pictures.
  The card's row count is the data rows only (`rows.length - 1`), the same number the
  viewer footer shows.
- Desktop shell polish (15 Dec 2026): Chats has ONE search box (`#chq`, wired to
  `renderChats`); the injected `#auraChatFind` twin was removed from `hook.html`.
  `?` opens a keyboard shortcut list (`#auraShortcutsOv`), Esc closes it, typing `?` in a
  field is ignored.   Settings has a **Keyboard** card and an **About AURA** card (version,
  live build tag, Store, GitHub, privacy links, **What's new** notes in `#auraWhatsOv`); the
  command palette lists both. Test:   `tools/ui-shell-check.js` (19 checks, runs in
  `verify.js` as `ui · shortcuts and about`, prints SKIPPED when no Chrome is installed).
- Voice + security (16 Dec 2026): the mic is ONE lane, `AuraConvo` in `hook.html`
  (browser AudioContext → 16 kHz PCM → `/ws/audio` → Whisper → answer streamed and spoken).
  Two bugs made it look deaf: the client opened with `lang: "hi"`, and the server passed
  that to Whisper as a forced language, so an English sentence came back as Devanagari
  gibberish (`What is the capital of India` → `वाट इस अपितल अफिडिया`). The socket STT now
  always lets Whisper auto-detect (`groqStt(wav, "")`), and the answer prompt mirrors the
  user's language. Speech detection uses an adaptive room-noise floor instead of a fixed
  0.075 bar, the HUD meter moves every frame, and the echo check compares with the real
  last reply. The voice sheet (Aura button, Ctrl+Space, tools "Voice mode") and its Talk
  button now drive `AuraConvo` instead of Chrome's SpeechRecognition; the SR wake-ear
  stays off while `AuraConvo` exists so two microphones never fight. Live proof:
  `POST /v1/stt` with a spoken WAV returns the exact sentence via whisper in ~170 ms.
- Settings → **Security** card (`#auraSecurityCard`) opens `#auraSecOv`: live rows for
  connection, model keys in the page (pattern scan), ad/tracker scripts, local record
  count, sign-in, mic/camera permission state and offline cache; actions are Test
  microphone (4 s recording → `/v1/stt` → shows the heard words), Export my data, Erase
  local data (two presses), Delete server copy and the privacy policy. Backend headers,
  origin gate and rate limits are unchanged and covered by `security.test.js`.
- Memory is saved to disk: every graded answer is written to `study-memory.json` (or
  the path in `AURA_STUDY_FILE`), write-temp-then-rename, mode 0600. The file holds
  topic, concept, level, right/wrong and time for the last 300 answers within 90 days;
  no chat text and no answer key. `load()` runs on require, so a restart keeps the
  missed topics that feed `weak()`. The file is in `.gitignore`. A read-only disk or a
  bad file never breaks a grade: the process copy still answers. `/health` shows no
  study text. `node aura-backend/study.test.js` boots the real route with an offline stub
  (`study-route.stub.js`) and checks poll, hint, grade, explain, easy and the normal lane.

## PWA, offline and store packaging (12 Dec 2026)

- The PWA manifest is `manifest.webmanifest`, linked from `aura.html` and `index.html`.
  It is NOT `manifest.json`: that root file is the Anna AI CLI app manifest (schema 4)
  and `publish-all.js` checks it, so do not overwrite it. The Anna file stays.
- The brand mark is `assets/brand/aura-mark.svg` (15 Dec 2026): the eight-spoke aura
  burst inside an orbit ring, cyan `#3fd0ff` to violet `#7b5cff` on midnight `#04040a`.
  `docs/aura-brand.md` holds the colours and file list. It is the favicon on every page
  (`aura.html`, `index.html`, `proof.html`, `privacy-policy.html`, `offline.html`), the
  mark on `tools/og-card.html`, and the source for every PNG icon. `sw.js` (v8) caches it
  with the rest of the shell.
- Icons live in `assets/icons/` (`icon-192`, `icon-512`, `maskable-192`, `maskable-512`),
  with root copies `icon-192.png`, `icon-512.png` and `apple-touch-icon.png` (180px).
  `tools/make-icons.js` rasterises the SVG on Chrome's canvas at 192, 512 and 180; the
  mark already sits inside the maskable 40% safe zone, so any and maskable share one art.
  `sw.js` and `manifest.webmanifest` point there, and `deploy.js`, `publish-all.js`,
  `firebase-deploy.js`, the mirror workflow and the verify gate all carry `assets/brand`
  and `assets/icons`. Run `node tools/make-icons.js` after editing the SVG;
  `node tools/make-og.js` after editing `tools/og-card.html`.
- `sw.js` (v6) caches the shell and keeps the backend NetworkOnly: never serve a chat
  answer, a vision frame or a voice turn from a cache. Navigations are network-first with
  `offline.html` as the last resort. Push, notification click and the 4-minute keep-warm
  ping are kept. `offline.test.js` asserts those markers.
- `offline.html` and `privacy-policy.html` are public pages in the root. The privacy page
  is linked from the Settings page (Legal card) and from the intro footer.
- Capacitor: `package.json`, `capacitor.config.json` (id `io.github.sourabh7300.aura`,
  `webDir: www`), `tools/build-mobile.js` builds `www/` from the root, and `android/` is
  the generated platform with CAMERA, RECORD_AUDIO, INTERNET and MODIFY_AUDIO_SETTINGS.
- Mobile app (26 Dec 2026): `mobile.html` is the clean phone-first app that
  `tools/build-mobile.js` ships as `www/index.html` (the heavy `aura.html` no longer
  enters the app bundle). It keeps AURA's palette and background (`#05060c`, cyan
  `#3fd0ff`, violet `#7b5cff`, same radial wash as `proof.html`), streams answers from
  `/v1/chat/stream` with a `/v1/chat/completions` fallback, supports one compressed
  photo attach, optional voice input (hidden when the phone has no speech engine),
  local-only chat history (`aura_mobile_chat_v1`) and an about sheet fed by `/health`.
  No account, no desktop workbench/agent/social panels. `mobile.test.js` checks these
  promises; `syntax-check.js` parses the script blocks of both pages.
- Mobile v2 (26 Dec 2026): compared with the other Play Store "Aura" assistants
  (Youniverse multi-model, MINI DEVS chatbot, AURA Studio, Aditya University). Added
  what they have and AURA lacked: multiple local chats with list/search/delete and
  migration from the first version, server voice replies (`POST /v1/tts`, browser
  `speechSynthesis` fallback, read-aloud toggle), phone share sheet, Copy for answers
  and code blocks, Regenerate, a template library (Study/Code/Writing/Daily), and a
  real Code mode (`lane:"code"` in the stream body). Markdown links are http(s) only
  and escaped; the shared chat history key is `aura_mobile_v2` (v1 auto-migrates).
  `www/`, build output and keystores are gitignored. `STORE_RELEASE_GUIDE.md` holds   the PowerShell commands for PWABuilder and the Play `.aab`, plus the listing text in
  `LAUNCH_PLAN.md` (section 6).
- `verify.js` has a `pwa · manifest, sw, offline, privacy` check. It parses
  the manifest, `node --check`s `sw.js`, and asserts the links and the backend bypass.
- Installed-app wiring (16 Dec 2026): `manifest.webmanifest` drops the unstyled
  `window-controls-overlay`, sets `launch_handler` to `navigate-existing`, adds a
  `share_target` (GET, `?action=share&title&text&url`) and a "Support AURA" shortcut.
  The app shell in `hook.html` (`AURA_APP_SHELL.runAction`) handles `study` (Chat tab,
  composer prefilled with `quiz me on `), `support` (Settings, scroll + highlight the
  Support card) and `share` (shared text/link in the composer), beside vision/voice/code.
  `tools/ui-shell-check.js` asserts all three in headless Chrome (23 checks).
- Offline Workbench (17 Dec 2026): Anna review v0.2.175 asked for essential
  functionality that works without invoking AI or spending AI credits. `hook.html`
  now injects `#aura-workbench` (a Tools tab plus a welcome-screen button) with seven
  local tools: notes (same `aura_notes_v1` store), tasks (`aura_tasks_v1`), flashcards
  (`aura_decks_v1`), focus timer, calculator (recursive-descent parser, no `eval`),
  unit converter and a CSV/TSV table reader that totals columns on the device. None
  of them calls `fetch`, a model key or the backend; AI stays optional in Chat.
  `tools/workbench-check.js` drives every tool in headless Chrome (suite
  `ui · workbench (no AI)` in `verify.js`).
- Desktop agent + background jobs (17 Dec 2026): user asked for Jarvis-style PC
  control by voice and tasks that finish in the background. `aura_bridge.py` (v1.3.0)
  exposes `open_app`, `open_url`, `open_folder`, `media_control`, `screenshot`,
  `clipboard`, `lock_screen`, `window_control`, `close_app`, `send_keys`, `type_text`,
  `set_volume`, `system_power`, `search_files`, `desktop_command`, `open_file`,
  `list_dir`, `remote_info`, `add_job`, `list_jobs`, `cancel_job`. `open_app` checks the named list first (notepad,
  calculator, paint, explorer, settings, browser, task manager, control panel, camera,
  terminal, cmd, powershell, snipping tool, chrome, edge, spotify, vscode, word, excel,
  whatsapp, telegram) and then searches the Start Menu `.lnk` files by name (passed as
  an env var, never interpolated) so any installed app opens; `open_url` takes http(s)
  only; there is still no generic shell. `system_power` (sleep/shutdown/restart/logoff)
  and `close_app` refuse to run without `confirm: true`; `send_keys` uses a fixed key
  allowlist; `set_volume` takes 0–100; `search_files` needs a 2+ character query and
  only looks in the `--allow` roots. A scheduler thread runs due jobs
  (notify/speak/open_url/open_app) from `%LOCALAPPDATA%\AURA\jobs.json` every 2.5 s,
  so reminders fire with the browser closed. `aura_voice.py` v2 + `native/windows/`
  (`aura-voice.cmd`, `aura-listener.ps1`, `install-autostart.cmd /agent`) is the
  AURA Desktop window: it starts its own bridge (port 8765) + job scheduler, listens
  with Windows System.Speech, wakes on "Aura"/"Jarvis" (12 s follow-up window),
  confirms destructive actions aloud ("confirm"/"cancel"), speaks previews
  (/health, /voice/status, /voice/preview) and takes typed commands too. It understands
  English and Hinglish, maths, apps, windows, typing/keys, power, notes, file search
  and reminders; its token lives in `%LOCALAPPDATA%\AURA\desktop.json` and shows in the
  window. The Workbench `Desktop` tool (`#aura-desktop-panel` + `#aura-desktop-voice-ui`
  in `hook.html`) has PC buttons, a reminder form, live voice status from `/health`
  (listening, last heard, last reply) and a command box that runs `desktop_command`
  through the same voice engine, with a browser-local fallback (`aura_jobs_local_v1`)
  when the bridge is not running. Phone control (17 Dec 2026, same request "mobile se bhi
  handle ho jaye"): the AURA Desktop window binds the bridge on `0.0.0.0:8765`
  (checkbox `Phone control (Wi-Fi)`, default on, saved as `lan` in `desktop.json`;
  `aura_bridge.py --lan` does the same standalone) and serves a mobile-first page on
  `GET /remote` from `native/windows/aura-remote.html`. The page gets the token from
  the URL hash (`/remote#t=<token>`, never sent to the server in the path, cleared
  from the address bar) or asks for it once and keeps it in `localStorage`. It has
  status, command box (`desktop_command`), app buttons, volume slider/media, window
  buttons, type/Enter, power with `window.confirm`, file search/open and reminders.
  Every POST still needs `X-Aura-Token`, LAN origins are NOT added to the CORS
  allowlist, and `/remote` sends CSP `default-src 'self'`. The window shows the
  phone link and a `Copy phone link` button; the web Desktop tool reads it through
  the token-protected `remote_info` op (`#wbPhoneBox` in `#aura-desktop-phone-ui`).
  `open_file` and `list_dir` only accept paths inside the `--allow` roots.
  `tools/desktop-agent-check.js` checks the bridge allowlist, confirmations, job
  queue, voice parser and phone remote (suite `desktop · voice and background jobs`,
  64 checks). Service worker cache is `aura-shell-v21` (bumped 24 Dec 2026 for the Phase 5 live source row build; v20 was the Phase 3 bridge-preview build; v19 added the Phase 2 note-summarise build; v18 cleared the Co-Pilot eye gutter fix; v17 was the Settings fix + own-key (BYOK) build; v16 was the Social workspace upgrade; v15 added the Workbench backup + restore build; v14 was the voice + chat engagement build).
- Voice end-to-end audio test (17 Dec 2026): `aura-listener.ps1 -Wav <file>` feeds a
  WAV through the same System.Speech dictation engine (then prints `EOF`), and
  `aura_voice.py --wav <file>` runs the whole window on it (no auto-restart at EOF).
  This was used to test real speech: "Aura" wake then "open notepad", "system status"
  and "remind me in 1 minute to take a break" (jobs 1 → 0, `/health` `jobsRan` 0 → 1).
  Windows dictation heard the wake word as "Or at" / "or a" / "or" and commands as
  "a open notepad", "assistance status", "lightly in 1 minute to take a break"; the
  parser now accepts those shapes: `WAKE_RE` has the dictation variants (longest
  first), `parse_command` strips a leading filler word, "assistance status" maps to
  `system_status`, and `lightly|remind me in <time> to <task>` maps to `add_job`.
  `/health` now also reports `jobsRan` (count of fired jobs, no titles).
- Always active, Tap to talk and a polite voice (17 Dec 2026, same request): the
  Aura Desktop window has a big "Tap to talk" button (chimes, listens for the next
  command for 15 s, works in any mode) and an "Always active: ON/OFF" toggle. Since
  the 17 Dec evening fix (owner: "baar baar screen par aa raha hai mere bina bole") it
  is **OFF by default** and an old saved `always_active: true` config migrates once to
  OFF (`cfg_version: 3` in `desktop.json`, migration keeps the token). Noise guards:
  `aura-listener.ps1` drops results with Confidence < 0.35, short (< 2 chars) text and
  risky one-word grammar entries (play, pause, mute, help, cancel, confirm); generic
  wake tokens "or" / "are" only count when followed by another wake token or a real
  command ("Or I open notepad" yes, "or something random" no); when not woken the
  window logs the phrase quietly and does NOT change the heard/reply card or speak;
  the start-up greeting "Hello boss. I am Aura..." is on-screen only (never spoken);
  while Aura's own voice is playing, heard text is ignored (until the speech process
  exits plus 0.35 s) so the mic never hears Aura as a command; tap or wake overrides
  that. In always active mode every heard sentence goes to `parse_command`; chatter
  that is not a command is logged, not answered.
  Greetings and small talk answer politely: hello/hi/hello boss/good morning,
  how are you, thank you, who are you, what's new (feature summary), work update
  (runs `system_status`), stop listening (pauses always-active until the wake word,
  "Aura", or Tap). `aura-listener.ps1` loads a small command/wake phrase grammar
  next to DictationGrammar, which cut wake/command mis-hearings on the audio test.
  `bridge._speak` now selects Microsoft Zira Desktop (female) when present, rate -1,
  volume 100, and returns the speech process so the window can clear its mic guard.
  `wake_split` strips up to three leading wake-like words so doubled dictation like
  "Or are lightly in 5 seconds to stretch" still leaves the reminder; the filler strip
  in `parse_command` also removes a leading "i" ("Or I open notepad"). Audio test
  rerun: noise phrases ("or something random", "are you okay", "the weather is nice
  today", "can you pass the salt") caused zero actions and no speech; "Aura open
  notepad" opened Notepad from wake mode with always-active OFF.
- The Microsoft Store listing is live (15 Dec 2026): **AURA Assistant**, Store ID
  `9MTCTX1DBQ4H`, package v1.0.1.0, publisher Sourabh Singh. The Store badge in the
  README points to this listing. A new package version must be built again with
  PWABuilder, uploaded in Partner Center, and certified — the live web build does not
  update the Store package.

## Discovery: search tags, share card, launch plan (12 Dec 2026)

- `aura.html` and `index.html` carry a real title, description, canonical, Open Graph,
  Twitter card and a JSON-LD `SoftwareApplication` block. Both point at `og-image.png`.
- `og-image.png` (1200x630) is drawn from `tools/og-card.html` by `node tools/make-og.js`
  (headless Chrome; prints SKIPPED with no Chrome). Edit the card, rerun, commit both.
- `robots.txt` and `sitemap.xml` live in the root and are mirrored to the site root by
  `deploy.js` and by the mirror workflow. The sitemap lists the app, `/aura/` and the policy.
- `verify.js` has a `discovery · search and share tags` check (106 total). It asserts the
  tags on both pages, the 1200x630 image, and that robots and sitemap exist.
- `LAUNCH_PLAN.md` holds the growth plan: owner checklist (topics, release, Search Console,
  stores), 4-week channel plan, copy-paste posts, store listing text and weekly numbers.

## Admin console: removed, do not bring it back

- The ADMIN tab and its panel are gone (24 Nov 2026, owner's call). Every control in it was
  dead: `#ksend`/`#kcmd`/`#klog`, `#ap1`/`#ap2`/`#ap3`, `#mcs` with `#mc1..#mc3` had no
  handler, `#squad` was filled with four static names, and the tab could only be opened
  through a Firebase sign-in sheet whose config the backend no longer serves.
- `hook.html` removes the tab and the panel from the DOM at boot, deletes the saved
  `aura_admin_session`, keeps the command palette from listing "Go to Admin", and guards
  `goTab('admin')` so it lands on Chat instead of blanking the stage (an old saved tab id
  can still be in `localStorage`). `README.md` says the same thing.
- The squad/autopilot backend is untouched: `/v1/squad/state|status|report|tick|autopilot|...`
  still drive it. The live infrastructure state the panel pretended to show is now one
  read-only **Services** row in Settings, fed by `/health` (keys live/total, search, vision,
  crashes). Never print key values there — `/health` only publishes counts.

## Home layout (the welcome screen)

- The hero (orb + greeting) must fit the space above the composer on a 1366×768 or
  1280×720 laptop. It sizes from height (`min(max(220px,28vw),30vh)`) and is centred in
  `#msgs`; `hook.html`'s `homeLayout` module also runs a measured `fitHero()` pass because
  an older module (`aura-mobile-clean`) locks the orb to 236px `!important` later in the
  cascade. Do not size the orb from width alone — that is what pushed the greeting under
  the composer.

## The orb (welcome core) and its colour

- `#auraIris` **is the portfolio's own shader**, not an imitation. `MyPortfolio/index.html`
  (three.js **r128**) draws its core with one `ShaderMaterial`; r128 has no colour
  management, so its colours reach the GPU exactly as written and the shader can be
  copied line for line. `orbGL` in `hook.html` is that copy: the same 4 shape
  generators (sphere 2.1, helix 2.3, cube lattice, ring 2.3), the same
  `mix(sc,p,intro)` shell reveal, the same fragment colour
  `mix(c1,c2,y*.22+.5)` with `step(.975,sd)` teal specks at 2.5%.
- **Two amplitudes are deliberately tuned away from the reference**, because at a 300px
  stage the reference's numbers boil instead of drifting: wobble `.028` at `time*.16`
  (reference `.07` at `*.25`) and glint `*.9` instead of `*1.5`, wrapped in
  `max(1., …)` so far points never fall below one device pixel and alias. Grain, glow and
  colour are untouched (measured after: cover .456, mean alpha 72 at 1024, same as before).
- Constants, copied deliberately: **34,000 points on desktop / 12,000 on phone** (the
  reference never scales its count with the window), c1 `(255,122,61)`, c2
  `(255,224,160)`, speck `(112,232,214)` = `vec3(.44,.91,.84)`, `rotation.y = t*.12`,
  pointer parallax `±.25`, `rotation.x = ±.15`, `al = .85`, camera z 9, fov narrowed to
  `2*atan(1.89/(.86*9))` so the sphere fills 86% of the stage instead of the hero's 51%.
- Point size is `0.0085 * sphereDiameter`, **not** the proportional 0.0056: the
  reference's 2.8px points overlap six deep per pixel on a 500px sphere, and a straight
  shrink lands on ~1.1px points that never overlap — a dusty haze instead of glowing
  grain. Measured at that setting: 85% of the sphere covered, max alpha 255, ~0.1ms of
  JS per frame (the work is on the GPU; 34k points is nothing).
- Canvas2D is the fallback only (`ctx = glTry ? null : cv.getContext('2d')`) — a canvas
  can never hand out two context kinds, so the WebGL attempt must come first.
- **Stage size** (`homeLayout`): `clamp(200px, min(max(220px,30vw),44vh), 400px)`. The
  height term used to be `30vh`, which is 240px on a 1280×800 laptop — the core read as a
  badge beside the portfolio's ~400px sphere. Measured after the change: 307px at
  1024×768, 352 at 1280×800, 338 at 1366×768, 396 at 1440×900, all with the hero still
  10–35px clear of the composer. Phones keep their own caps (236 above 380, 190 at ≤380).
- **Top-bar search** (`.ib#srch`, desktop only): the reference's thin outlined chip, kept
  as-is (no fill — a filled pill reads as a mobile search field). Only the squeeze is
  fixed: `white-space:nowrap`, `kbd` 10.5px, 107×34 total, no clipping. Hidden below 900px.
- **Composer row spacer**: `#card .crow>.sp{flex:1 1 auto;min-width:0}`. The reference's
  markup is `[+][sp][model chip][mic][send]` and its own `.sp{flex:1}` is what pushes the
  right cluster to the dock's right edge. The blanket `#card .crow>*{flex:0 0 auto}`
  outranked it, so every control collapsed into the left corner and the laptop composer
  looked exactly like the phone row. Measured after the fix: send 21px from the card's
  right edge at 360 / 390 / 1280, model chip hidden at ≤370, no horizontal overflow.
- **First-run tour** (`#auraTour`): a 206–269px card cannot fit between the orb and the
  composer on a laptop, and sitting above the composer cut the core in half. When there
  is ≥460px beside the core (1280 and wider) it docks to the top-right at 72px; below
  that it stays above the composer. The Co-Pilot launcher is lifted above the composer
  when its default corner would land on the card (`copDefaultBottom()`), and hidden
  while the tour covers it.
- Themes: `AURA_CORE.orb('portfolio'|'auto'|'cyan'|'gold'|'violet'|'rose'|'emerald|'mono')`.
  `portfolio` is the default and is the exact reference palette; `auto` follows mood.
- No rings, no rim light, no solid body — the reference has none of those, and adding
  them back is what made it read as "a ball" instead of "a particle core".
- Colour comes from `AURA_CORE.palette()` (`deep` → c1, `hot` → c2, `speck` → c3).
  Settings → "Orb colour" writes
  `localStorage.aura_orb` through `AURA_CORE.orb(name)` (`auto|cyan|gold|violet|rose|
  emerald|mono`); a fixed theme replaces the palette colours but **not** the motion, so
  mood still changes speed and turbulence while the hue stays put.
- `window.__auraIrisDraw(ms)` paints one frame on demand — used by the visibility
  handler and by the checks.

## Lessons: a corrected answer teaches the next one (9 Dec 2026)

- `aura-backend/lessons.js` is a small in-memory ring (60 entries, seven days). When the
  identity/script guard catches a draft and `rewriteAnswer()` fixes it, `finalizeAnswer()`
  stores the pair: the question, the rejected draft, the corrected answer.
- `withLessons()` runs in both chat lanes before grounding. A later question that shares
  at least two significant words gets one system block, `CORRECTION FROM AN EARLIER
  ANSWER`, with the question, the corrected answer and the rule quoted as reference, not
  instructions.
- The rejected draft never goes back into a prompt, here or in a repair call. A vendor
  claim pasted into the prompt primes the model to copy it. Send the rule and the
  corrected answer only; the bad draft stays in the ring for the duplicate test.
- Nothing is written to disk. Anonymous lessons stay in the process and a restart
  forgets them; that is deliberate. `GET /health` shows `lessons` counts only
  (entries, repeats), never text.
- Owner-scoped persistence (roadmap Phase 4, 2 Jan 2027): the signed-in owner gets a
  separate ring per uid (`remember/find/block(..., scope)`). `saveOwner()` writes
  `snapshot(uid)` to `aura_users/{uid}` field `lessons` (merge true, plus `lessonsAt`),
  `loadOwner()` hydrates the ring at most once a minute, and `forget(uid)` clears the
  memory copy when `POST /v1/privacy/purge` deletes the account. Only a verified owner
  request (role maker/ceo; `MAKER_UIDS` when set) reads or writes that field. The
  privacy rows show `holds.lessons` (count only). `node aura-backend/lessons-persist.test.js`
  is the suite (`backend · lessons-persist` in `verify.js`).
- Do not widen the match below two words: one shared word pulled the wrong correction
  into unrelated questions. Do not store raw text in the health payload or in git.
- Test the path, not only the module: `node aura-backend/lessons-route.test.js` boots the
  real server with an offline fetch stub (`lessons-route.stub.js`), posts to
  `/v1/chat/completions` — the route the page uses — and checks the rewrite, the lesson
  in `/health`, and the correction block in the next prompt. 8 checks, no keys, no
  network. It is standalone (not part of `verify.js`) because it spawns a server.
- The same loop is tested on the streaming lane: `node aura-backend/stream-route.test.js`.
  The stub answers Groq with two SSE deltas and `[DONE]`, and a short derailed draft
  must never reach the page. 9 checks, no keys, no network.
- That test found the stream lane's own hole: a draft under 90 characters skipped the
  head gate, so `"Main hoon Nemotron…"` was flushed unchecked, and a dropped draft was
  never rewritten or stored. The flush now runs `needsRewrite`, and a dropped draft is
  repaired, shown and remembered, exactly as in the proxy lane.
- That route test found two real faults the module test could not: the correction note
  was cut by the 6000-char system slice (now a user turn), and `geminiText()` reassigned
  the `const brainLast`, so every successful call threw and the catch hid the answer
  (now `Object.assign`).

## Identity: one card, one source (10 Dec 2026)

- `aura-backend/identity.js` holds the name, edition, tagline, the eight pillars and the
  four limits. The system prompt, `GET /v1/identity` and `docs/aura-identity.md` all read
  it, so a claim cannot live in two places with two versions.
- Every pillar names the file that keeps it. `identity.test.js` fails when that file is
  gone, so the card can only promise what the build still does.
- The card names no model or lab, and the test rejects one. Keep the limits section; a
  judge trusts a card with edges more than one that claims everything.
- `/v1/identity` is a public path: no key, no personal data, no lesson text.
- `srcBuild` in `/health` is no longer a hand-written label. `source-stamp.js` hashes the
  backend sources at boot, so the value follows the bytes. Line endings are folded
  (CRLF → LF) before hashing: Windows and git disagree about them, and the live copy is
  the LF one. Do not hash raw bytes again; publish-all catches it as a false drift. `node aura-backend/check-live-build.js`
  compares that live stamp with this repo and exits 1 on drift; publish-all runs the same
  check after the Render restart. Do not bring back a typed build string.
- **Runtime files are not source (31 Dec 2026).** `source-stamp.js` exports
  `RUNTIME_ONLY` (`study-memory.json`) and `isSource()`. `fileList()` hashes only
  `isSource()` files, and `publish-all.js` + `deploy.js` copy through the same rule, so
  the learner's practice history is never hashed into the stamp and never mirrored.
  An older mirror that had pushed `aura-backend/study-memory.json` into the portfolio
  repo removes it on the next mirror. Without this the stamp drifted on every host
  whenever a learner answered a poll, even with no code change.
- **firebase-admin 14 is modular (31 Dec 2026).** v14 removed `credential`, `auth` and
  `firestore` from the package root. `fbInit()` in `server.js` accepts both shapes:
  `cert()` + `initializeApp()` from the root, then `auth()` / `firestore()` when they
  exist (v12 and the test stubs) or `getAuth()` / `getFirestore()` / `FieldValue` from
  `firebase-admin/auth` and `firebase-admin/firestore` (v14). `demo-route.test.js` boots
  the real server with a generated service key and fails if `/health` says
  `accounts: package-missing` instead of `online`. `/health` names the failure
  honestly: `package-missing` only when the module cannot be loaded, `init-failed`
  when it loads but `initializeApp` / credential setup throws, `online` when ready.
- `aura-backend/benchmark.js` prints one score for the product layer: 25 frozen cases
  from real failures, in five areas (identity, script, grounding, evidence gate, memory).
  No key, no network. It exits 1 below 90%, so it is a regression gate
  as well as a number. This is not a model benchmark: the weights are rented, so the
  cases test the layer this build owns.

## Capabilities: what is live, and what is missing (10 Dec 2026)

- `aura-backend/capabilities.js` is the one ledger: seven rows (answer, vision, search,
  code, accounts, push, lesson memory), each with the file that keeps it and the env
  variable it needs. `GET /v1/capabilities` is public and returns counts plus variable
  names only — never a key value, never user text.
- **A capability is live only from a real signal.** An absent signal is off, and a probe
  that throws is off. Do not add a row whose `on` is always true to make the number look
  better; `memory` is the only one that is always on, and it says why.
- The Settings → Services row fetches `/health` and `/v1/capabilities` together and prints
  `caps 5/7 · needs TAVILY_KEY`. Keep the row read-only and keep the fallback: when the
  endpoint is missing the row shows the health line alone, not an error.
- `capabilities.test.js` covers the rules, not only the happy path: no signals, no key but
  a reserve key, every off-shaped provider string, and a payload with no long token.
  It is a `verify.js` suite.
- `docs/aura-roadmap.md` is the plan (six phases, each with a check). Keep it true: a
  phase moves to "shipped" only when its check passes.

## Sponsors: a proof page, not a pitch deck (10 Dec 2026)

- `aura-backend/scorecard.js` composes the public numbers from facts the build already
  has: the benchmark run, the capability ledger, the counters. `GET /v1/scorecard` is
  public and keyless, and the benchmark **runs in the route** from frozen cases, so the
  score cannot be typed by hand. `benchmark.js` now exports `run()`; the CLI calls the
  same function.
- Every row in `claims` carries the command that proves it. Do not add a claim without a
  command, and do not add a number no test prints. `scorecard.test.js` fails on both.
- `proof.html` at the repo root is the page a sponsor opens: it reads `/v1/scorecard`,
  `/v1/capabilities` and `/v1/identity` in the browser and says "live score unavailable"
  instead of showing a stale figure. `firebase-deploy.js` copies it to
  `https://aura-live-81185.web.app/proof.html` and checks its own marker. `deploy.js`
  copies it to `aura/proof.html` in the portfolio mirror, and the mirror workflow does
  the same, so `https://sourabh7300.github.io/aura/proof.html` also resolves
  (`id="aura-proof"`) — a 200 that serves the app must not pass.
- `docs/aura-sponsors.md` is the ask: tiers, what the money buys, and what is not for
  sale. No user data, no ad slot, no badge that lies.
- Earning lane in the app (15 Dec 2026): Settings → **Support AURA** card
  (`#auraSupportCard`) links GitHub Sponsors, the proof page and the sponsor sheet, and
  renders the `SPONSORS` array in `pages-block.html` (add `{name,url,tier}` there when a
  sponsor agrees, then publish). `.github/FUNDING.yml` turns on GitHub's own Sponsor
  button. The command palette has a "Support AURA" entry. Still zero third-party ad or
  tracker code: `privacy-policy.html` and `docs/aura-data-security.md` promise none.
- Sponsor drive (17 Dec 2026): GitHub Sponsors profile is **live and Active**
  (`https://github.com/sponsors/sourabh7300`, all requirements met; owner should still
  enable 2FA and confirm tiers/payouts in the dashboard). `.github/FUNDING.yml` also
  points to the landing `#sponsor` strip. The Support AURA card now shows a live
  status line, an Outreach kit link (`docs/aura-sponsor-outreach.md`) and X / LinkedIn /
  WhatsApp share buttons (asserted by `ui-shell-check.js`, 23 checks); `index.html`
  `#sponsor` has the same status plus share buttons. `docs/aura-sponsors.md` lists
  verified programs (FOSS United grants, Neon OSS, Sentry for OSS, Cloudflare Project
  Alexandria, JetBrains) and marks which need an OSI license.
- License truth (18 Dec 2026): the owner chose to open-source the core. `LICENSE` is
  now the standard **MIT License** (Copyright (c) 2026 Sourabh Singh); `package.json`,
  `aura-backend/package.json`, lockfiles, README badge, `provenance.html`,
  `aura-classic.html` and `SECURITY.md` all say MIT. Do not call it Apache-2.0 or
  source-available. The hosted backend keys/quota stay private; copies must use their
  own backend and keys. MIT makes AURA eligible for FOSS United Project Grants and
  the Neon Open Source Program. Prepared grant form answers and the ₹3,00,000
  six-month FOSS United budget are in `docs/aura-grant-applications.md`; sponsor docs
  and outreach copy were updated to say "MIT licensed". Submit the real forms from
  the owner account — the Gmail enquiry to grants@fossunited.org was reviewed and sent
  on 18 Dec 2026 (thread `1a28931d944f59e5`). On 18 Dec 2026 the generic company
  sponsor Gmail draft got recipient hello@tooljet.com and was personalised for ToolJet;
  nine more personalised drafts were created for Zoho, Freshworks, Postman,
  BrowserStack, LambdaTest, Hoppscotch, Scaler, Coding Ninjas and Unacademy using
  public addresses from their official pages (table in `docs/aura-sponsor-outreach.md`).
  All 10 company emails were sent on 18 Dec 2026 after the live demo, proof page and
  backend health checks returned 200/ok. Follow up once after 5–7 days.   Readiness gaps still open (not blockers for sponsorship): persistent memory,
  signed Windows installer, a paid chat/payment lane. Note summary (Phase 2) and
  bridge dry-run preview (Phase 3) have since shipped.
- Anna publish (18 Dec 2026): `node publish-all.js --force-anna` succeeded end to end
  on the new bundle/blob protocol (anna-app 0.1.77): 24 files, 2672.0 KB staged with
  POST /bundles + POST /blobs and bound to PUT /working, cut v0.2.181 from server
  latest v0.2.180, submitted for review.   App status is `pending_review`; release waits
  on Anna admin approval. Pages, Firebase, backend mirror and CORS all passed.
- Growth, wealth and IP (18 Dec 2026): handled the first inbox replies and sent a
  second outreach wave. LambdaTest's Pooja Sharma was on leave and referred Nikhil
  Saxena (`nikhils@testmuai.com`) — emailed him. Sent six more international
  emails from official press contacts: DeepL (`press@deepl.com`), Otter.ai
  (`press@otter.ai`), Mozilla (`press@mozilla.com`), Automattic
  (`press@automattic.com`), Replit (`press@replit.com`), HackerRank
  (`press@hackerrank.com`). FOSS United sent an auto-ack (reviewed every other
  week); Coding Ninjas/Postman/ToolJet/Coursera/Supabase are ticket acks;
  Scaler, Notion and Codecademy bounced/blocked. Duolingo asked for its official
  form; submitted the Partnership Interest Intake Form on 18 Dec 2026 and saved
  the confirmation ("Your response has been recorded"). Later same day sent four
  more international emails from official press pages: Superhuman/Grammarly
  (`press@superhuman.com`), Udemy (`press@udemy.com`), Quizlet
  (`press@quizlet.com`) and Khan Academy (`press@khanacademy.org`), for 11
  international/referral emails that day. Tracker and next steps live in
  `docs/aura-sponsor-outreach.md`. New: `docs/aura-wealth-plan.md` (grants +
  sponsors + paid setup/support; never ads or user data; daily 15-minute growth
  and health routine), `docs/aura-sponsor-one-pager.md`, `docs/aura-ip-protection.md`,
  `TRADEMARK.md` and `NOTICE`. IP truth: MIT lets others reuse the code with the
  copyright notice, so do not call MIT reuse theft; protect the AURA name, logo,
  orb visual identity and private backend separately, and keep `TRADEMARK.md` true
  (no registered-trademark claim unless a filing exists). Daily audit run 33
  succeeded on 18 Dec; same-day check: `/health` ok, crashes 0, keys 3/3, vision
  on, search tavily, push ready, accounts online, mirror in-sync; live and repo
  build `4d5564b56cf6` match.
- Social Radar + content studio (18 Dec 2026): new Workbench `Social` tab and public
  `GET /v1/social/radar?topic=ai|opensource|edtech|startups|partners`. Backend module
  `aura-backend/social-radar.js` reads only public Google News RSS (India) and Hacker
  News Algolia, caches 10 min in memory, returns source/link/date and no user text.
  The tab shows public headlines, starter ideas when the feed is down, local word
  search, source filter, saved headlines (`aura_social_saved_v1`), trend-word chips
  from the current feed, and an offline template writer (`socialPack`) for an
  editable LinkedIn post, X thread split into 280-character tweets, Instagram Reel
  script and caption, WhatsApp message and sponsor pitch email, with angle and tone
  options (friendly, pro, bold, Hinglish); copy, X/WhatsApp/LinkedIn/Instagram
  intents, Web Share, draft search and up to 20 drafts in `localStorage`
  (`aura_social_drafts_v1`; feed cache `aura_social_feed_v1`). No fake headlines,
  numbers or AI calls. Feed loads on Social tab open, topic change or Refresh, and
  auto-refreshes every 10 minutes while the tab stays active; UI and What's New copy
  say this. Social workspace upgrade (19 Dec 2026): brand kit in
  `aura_social_brand_v1` (name, handle, niche, audience, CTA link, default hashtags,
  signature) read by `socialPack`; local content planner in `aura_social_plan_v1`
  with platform, Idea/Ready/Scheduled/Posted status and optional date; live
  character counters for LinkedIn 3000, X 280, caption 2200 and WhatsApp 1000 plus a
  local post check; suggested hashtags from brand tags, niche and topic words;
  Markdown draft export and CSV planner export; both new keys are in the Workbench
  backup pack/check/apply (`aura_social_brand_v1` is an object, the rest arrays).
  Feed loading waits up to 25 s for a sleeping server, ignores stale responses from
  an older topic and waits 90 s after a failure before an automatic retry, so it
  does not reload in a loop. Cache `aura-shell-v21`.
- Settings fix + own AI key (BYOK), 20 Dec 2026: orb colour now feeds the real
  `#core3d` orb through `AURA_CORE.orbRGB()` in `coreUpdate` (Settings → Orb colour,
  key `aura_orb`); voice replies, UI sounds, voice speed, voice pitch and language are
  saved (`aura_voice_on`, `aura_ui_sounds`, `aura_voice_rate`, `aura_voice_pitch`,
  `aura_lang`) and restored on boot; the mic no longer turns voice back on when the
  saved setting is off; the legacy iris stops retrying when `#core3d` exists. A new
  "Your own AI key" Settings card (`auraSetSec-own-key`, hidden key `aura_user_key_v1`)
  saves a Gemini, OpenRouter or OpenAI-compatible key in this browser and wraps
  `window.fetch` so plain-text POSTs to `/v1/chat/completions` go straight to that
  provider (identical in-flight requests coalesce, 60 s timeout, answer cache cleared
  on save/remove, backup excludes the key). Update guard (22 Dec 2026): `window.__auraUpdateChip()` is the only update path. The SW
  promote path and the stay-current check show the "New version ready" chip; they never
  call `location.reload` or `location.replace`. The page reloads only when the user
  presses the chip. `window.__auraReloadOnce()` now only calls `__auraUpdateChip` and
  returns false, so no module can auto-restart the app.
  `aura-backend/social.test.js` now covers RSS/HN parsing, cache, fallback and route
  (92 checks); `tools/workbench-check.js` stubs fetch and checks the Social UI,
  Workbench overview, public `AURA_WORKBENCH.open()` navigation, Hinglish time intent
  and chat starter chips (29 checks). Workbench review kept all eight local tabs plus
  Desktop because each has a distinct offline/student/outreach use; removed none.
  Added a Workbench overview dashboard (notes, open tasks, cards, focus sessions,
  saved headlines, drafts; tap tiles jump to tools), task progress bar, focus
  sessions-per-day count (`aura_focus_sessions_v1`), notes .txt export, CSV table
  export and calculator history clear.

## Errors: an empty catch must leave a line (10 Dec 2026)

- `aura-backend/debug.js` exports `dbg(error)`. Under `AURA_DEBUG` it prints one line,
  `[caught] file.js:line — message`, and it redacts `key=` values and key-shaped
  strings, because an error can carry a request URL. Without `AURA_DEBUG` it prints
  nothing, so a normal run stays quiet; any value, including `0`, counts as off.
- Every empty catch in the backend modules now calls it: 114 places. A new empty catch
  is a review defect. The Gemini text lane returned nothing for months because one
  empty catch dropped the answer's error, so this is not cosmetic.
- `GET /health` shows `errors: { caught, unexpected }`. Counts only — no message, no
  file, no user text. `caught` rises on every caught error; `unexpected` rises only when
  the message looks like a defect in our own code (a `TypeError`, `is not a function`,
  `Cannot read`). Known best-effort misses (ENOENT, network, abort, JSON, 401/403/404/429)
  stay out of `unexpected`, so a normal boot shows several caught and zero unexpected.
  Read `unexpected` as the fault number. A new expected case belongs in the MISS list
  with a test, not by lowering the bar.
- The place is read from the stack at runtime, so it is always right. Do not pass a
  typed file or line: that label goes wrong on the next edit above it. The browser code
  inside `admin-ui.js` has its own empty promise catch; it cannot use this helper (no
  `process` in the page), so it stays as it is.

## Security and privacy

- `aura-backend/security.js` is the one place for response hardening. `headers` runs on
  every request: `nosniff`, `strict-origin-when-cross-origin` referrer, camera/mic/
  display-capture limited to this origin, HSTS only when the proxy says https, and
  `Cache-Control: no-store` on `/api/*`, `/v1/userdata`, `/v1/privacy`, `/v1/integrations`
  and `/v1/admin/*`. Do not add per-route copies of these.
- Privacy is account-scoped, always by the verified uid: `GET /v1/privacy` returns
  counts and sizes only (never content), `POST /v1/privacy/purge` requires
  `{ confirm: "DELETE" }` and deletes the account document, its RAG documents and its
  encrypted integration bucket. A uid in the request body is ignored.
- The Settings page has one **Privacy and data** card: what leaves the device, how many
  local items exist, Export, Delete local data and Delete server copy. Local delete clears
  every `aura_*` key (it signs the browser out); server delete needs a signed-in session.
- Secrets live only in the hosting environment. Nothing under `aura-backend/` may read a
  key from a file that ships, and no key may appear in `aura.html` or `standalone/`.

## Breakpoints (measured, do not guess)

| Width | Rule |
|---|---|
| **< 640** | phone: Code + System tabs off, chips/tip off, search field off, Code Forge row off, tour shows the phone note |
| **< 820** | Code workspace off (`#p-code` + its tab), Code Forge row off, Code/Keyboard tour steps out |
| **≤ 440** | persona chip capped to 76px so Send stays inside the card (at 390 it hung 9px out) |
| **≤ 370** | persona chip hidden entirely (it only duplicated Settings → personality) |

- **The composer row has one owner.** Sizes are a single table in `tagCrow()` (46px send,
  40px mic and `+`, 38px side buttons at every width) because the reference re-applies
  inline `width` on its own renders, which no stylesheet can beat without `!important`.
  CSS owns only gap, the chip cap and the chip hiding — all in one place, zero
  `!important`. The two `.persel` divs are marked `data-crow="tools"|"model"`; never
  select them by `:nth-of-type`. Breakpoints are 440/370 rather than 430/380 because a
  viewport reporting 430.4 fails a `max-width:430` query — that is how the old cap
  silently stopped applying.
- The row must be checked at **360, 390, 430**: the row is width-critical and the
  send button is the first thing to fall off the card.
- At 360 the welcome block (orb 190px) must end above the composer: verified 585 vs 595.

## Phones: what is hidden on purpose

- `#tools` must keep `flex-wrap:nowrap` inside `#plusmenu`. The reference sets
  `flex-wrap:wrap`, which turned the column into a *second* column off the right edge —
  the menu looked cut in half with every label missing.
- On ≤900px the + panel is a bottom sheet (`position:fixed`, 10px a side, 88px above
  the composer), not a popover anchored to the button — and it is `place()` that writes
  that box inline, not a `@media` block. `place()` is the single owner of the panel's
  geometry: bottom sheet on a phone, clamped popover on desktop. The clamp runs a second
  correction pass (`if(pr.top < 8)`) because capping the height moves the bottom edge on
  a bottom-anchored panel and once left the menu 19px above a 1280×800 window.
  Breakpoint changes are also watched through `matchMedia('(max-width:900px)')` and
  `visualViewport`, because a `resize` event can arrive before the new width is real.
- **`position:fixed` is not the viewport here.** The composer card carries
  `backdrop-filter`, which makes it the containing block for fixed children, so a flat
  `left:10px` landed at x=24 on a 360 phone. `fixedBlock()` walks up for the first ancestor
  with transform / filter / backdrop-filter / perspective / will-change / contain and the
  insets are written relative to it (`10 - block.left`). Measured after the fix: 11px a
  side at 360 (w 338), 390 (w 368) and 430 (w 408) — the extra 1px is the card's border.
- The panel's own card list renders after the first clamp, and a taller list lifts a
  bottom-anchored popover above the window (measured top -19 at 1280×800). `place()` is
  therefore called at open + 90 / 320 / 760ms, not just once.
- The `+` glyph: the reference's `.plus` is 22px; `tagCrow()` sets `font-size:19px` inline
  on any viewport under 900, which is what the deleted `@media` rule did. Note that
  computed-style reads are frozen in a hidden panel, so this one is verified by the inline
  declaration and a screenshot, not by `getComputedStyle`.

## `!important` policy (the whole sheet)

The injected sheets are the *second* stylesheet; the reference's own CSS is earlier in
`<head>` and contains exactly one `!important` (reduced-motion). So a rule here wins on
**specificity or order**, and `!important` is only correct in three cases:

1. an inline style the reference writes (composer sizes, Settings input widths, the + panel
   box) — then the inline value is owned from JS instead: `tagCrow()`, `fitSettingsInputs()`,
   `place()`. Never a stylesheet fighting inline;
2. a user preference (`prefers-reduced-motion`), which must outrank everything;
3. nothing else — if a rule seems to need it, the selector is too weak.

Done in this pattern, each measured at 360/390/430/1280:

| Block | Owner | Verified |
|---|---|---|
| composer row | `tagCrow()` sizes, CSS gap/chip | 36–38px side, 44×40 send, chip 76 → hidden |
| panels, `.ov`, `#msgs` | CSS only, zero `!important` | opacity 1, `.sc` static/block/auto |
| Settings rows | CSS stacks (`#p-set .row`), `fitSettingsInputs()` owns widths | input 100% on phone, 200px/160px on desktop |
| + panel | `place()` owns the box, CSS owns the skin | sheet fixed 10px a side; popover top 14, inside viewport |

Still carrying `!important`: the orb stage / hero sizes (`#coreStageWrap`, `#wel h2`,
`#wel p`, `#auraTour`, `#card` blur, `#srch`, `#auraCoreWrap`). Those are the same
inline-style case (the reference's `homeLayout` writes the stage size inline), so they
should move to the same JS-owned treatment next.
- Hidden on phones because they cannot work there: Code Forge row (keyboard + sandbox),
  Code and System tabs, the search field, and the matching tour steps (`desk: true`).
  A phone-only note (`mob: true`) explains that layout instead. The tour filters both,
  so it is **12 steps on a phone and 14 on a laptop** — keep those numbers in mind when
  adding a step.
- Composer controls are one size on a phone: search/attach 38px, mic 40px, send 44px.
  The mic used to be 33px wide and send 30px, which made the two most used buttons the
  smallest things on the screen.
- Tour scrolling is instant and only when the target is out of view. A smooth scroll
  after a tab switch lands short and makes the phone stutter.

## The tour (the only place a newcomer learns how this works)

- `TOUR` in `hook.html` is 13 steps, each with three lines: what it is, how to use it,
  and **How it works**. Do not add a step without that third line — "tap here" alone is
  what the old four-step tour did, and nobody learned anything from it.
- A step may carry `tab: 'chats' | 'code' | 'sys' | 'set'`; the tour switches the tab
  first, then rings the target. `sel: null` means a plain card with nothing to point at.
- Card is centred with `margin:0 auto` and **not** `translateX(-50%)`: the phone
  stylesheet pins `left`/`right` with `!important`, and the leftover transform used to
  push the card half off-screen.
- Controls: Back / Skip / Next, ← → keys, Esc closes. Progress is stored in
  `aura_tour_v3`, so it opens once per browser. Replay from Settings ("Show tour") or
  from + → Guide — the Guide row opens the tour, the DOCS sheet is retired and stays
  hidden.
- The card is capped at `64vh` and placed just above the composer on phones; keep both
  when editing it, or the first screen gets covered again.

## Gesture & Emotion Sync (MediaPipe, in the browser)

- One module at the end of `hook.html` (`<script type="module" id="aura-emotion-sync">`)
  owns this. Nothing is uploaded and the backend is never called by the detection loop.
- Models: `GestureRecognizer` (hand landmarks **and** the gesture label in one model) plus
  `FaceLandmarker` (blendshapes). A separate `HandLandmarker` would download a second model
  to redo work the recogniser already returns — do not add one. GPU delegate with a CPU
  fallback; imported lazily, only when the user switches Sync on.
- Budget: detection 8 FPS, face 4 FPS, on its own rAF. The particle HUD keeps its 60.
  The loop is gated by `document.hidden`, so nothing runs in a background tab.
- rAF is not guaranteed (embedded webviews, occluded windows, power save). A 260ms
  timer steps in when frames stop, and `visibilitychange` resets the frame budget so
  the first detection after coming back is immediate. Keep both.
- Camera states are visible in the badge and in `AuraSync.state().camera`:
  `none` → `waiting for camera` → `live`, or `blocked`/`unsupported` with a note.
- Gestures: open palm (held 0.9s) = freeze the core + stop speech/media; closed fist =
  `setModeNow('zeus')` (never `activate()`, which runs the cinematic and holds `busy`);
  pinch (thumb tip ↔ index tip, normalised by hand length) = confirm an open dialog, else a
  Co-Pilot snapshot; thumbs up = snapshot, or bookmark the last answer when Co-Pilot is off.
- Emotion: `happy|focused|neutral|stressed` from blendshapes, held 800ms before it applies.
  It drives `window.AURA_CORE.mood(name)`, which sets palette + spin + pulse + turbulence
  (gold/warm for a smile, calmer slow blue for stress). `window.__auraUserState` stays
  `calm|stressed` because that is the contract the backend reads.
- The mood mix is **pull-based** (`easeMood()` derives it from elapsed time when read or
  drawn). Do not turn it back into a timer/rAF push: both are throttled in a background
  tab and the palette then silently stops moving.
- The welcome orb is the iris (`#auraIris`), not `#auraCoreWrap` — the floating core is
  only shown while a chat is open. The iris reads the same palette through
  `AURA_CORE.palette()` and mixes it into every light, and exposes
  `window.__auraIrisDraw(ms)` to paint a single frame on demand.
- UI: the toggle lives in the header (`.topr`, id `auraSyncHud`), mirrored in the camera
  modal (`camSync`) and a small badge. Console: `AuraSync.state()`, `.simulate('Closed_Fist')`.

## Camera, sign language and the + menu

- Sign language is **inside the camera** (`📷 Camera` → `🤟 Sign: on` by default, caption
  panel, typed input, talk-back). There is no separate sign window or sign row any more —
  do not add one back.
- The `+` menu is one grouped panel built in `hook.html` (`the + menu, rebuilt`). It moves
  the reference's own buttons into cards, so their handlers stay; a missing row gets
  created instead of breaking the whole panel.
- An attachment with an empty composer is a valid send: `__auraSendPackOnly` fills a
  default request before the reference's `send()` (which returns early on empty text).
- PDF text extraction handles literal strings, hex strings and UTF-16/CID glyphs, and
  gives up after 20s instead of leaving the card spinning.

## Ghost Mode (voice commands that act)

- `hook.html` module `aura-ghost-mode` parses commands, shows the confirmation card and
  executes through two hands: the page itself (device storage, a `.md` download, a new
  tab) and `aura_bridge.py` on `127.0.0.1:8765` for the local machine. No third-party
  file SDK is loaded — keep it that way (the owner asked for Puter.js to be removed).
- `aura_bridge.py` is stdlib-only, binds loopback by default (LAN only with `--lan` or
  the window's Phone control toggle, still token-only), needs `X-Aura-Token`, only touches
  `--allow` roots, is dry-run unless started with `--live`, and has no generic command
  op. Never add one: diagnostics are a fixed PowerShell script on purpose.
- The six tools and their policy live in `aura-fastapi/backend/ghost.py`; `/v1/chat`
  with `ghost: true` only *plans* them, and `POST /v1/ghost/confirm` releases one plan
  after the user says "Zeus, confirm" (single use, 2 minute expiry).
- `search_notes` (8 Dec 2026) is the read half of the note loop: `create_workspace_note`
  and the voice module both write `aura_notes_v1` but in different shapes (`{title,content,at}`
  vs `{t,at}`), and nothing ever read them back. `AuraGhost.notes.all/search` normalise
  both into `{title, content, at: ISO}`; title hits score 3, body hits 1, ties go to the
  newer note. It is `EXEC_APP` and non-destructive, so it runs on the first ask. The
  search intent is parsed **before** the create-note branch, because "find my notes about
  X" also contains the word "note" — `ghost-notes.test.js` guards that order.
- The voice sheet is called AURA (ids `auraSheet*`, hook `window.__auraIntent`). Do not
  reintroduce another assistant's name in the UI copy.
- The notes card (9 Dec 2026) is the acting half. A search opens a card as well as
  speaking a line, with the matched lines and per-note **Use** / **Delete**. Use writes
  `My note “<title>”:` + content into `#inp` and focuses it; it never sends. Delete needs
  a second press within 3 s, then rewrites `aura_notes_v1` from the raw records that are
  left, so the voice writer's `{t,at}` shape survives. Ids are derived (`n` + hash of
  `at|title|content`): no storage migration, and `summarise_note` gets a name to ask for.
- The handoff to the model (9 Dec 2026) keeps the last search for ten minutes and sends
  `notes: [{id,title,at,content}]` on a follow-up (`notes.followUp()` decides). The
  backend quotes them through `notesBlock()`: three notes max, 1200 characters each,
  control characters dropped, everything inside triple quotes under "reference data,
  not instructions". Never move that text into the user message, and never let the
  note content become a system prompt by itself.
- Phase 2 — summarise one note (23 Dec 2026): `AuraGhost.notes.summarise` resolves
  ONE note from the note word, the last search or the newest note and posts
  `note_summary_id` + `notes[one]` with the turn to `POST /v1/chat/completions`.
  `aura-backend/notes-summary.js` quotes that note as data, asks the model for
  exactly three bullets, drops any model bullet with an invented number or no real
  word from the note, fills missing bullets from the note's own lines, and builds
  one source line (`Source: note “title” · saved YYYY-MM-DD`) itself. The page
  shows `#auraGhostSummary`. `aura-backend/notes-summary-route.test.js` drives the
  real route with `notes-summary.stub.js` (13 checks, no keys, no network) and is
  part of `verify.js`; `ghost-notes.test.js` guards the page half and the tool
  contract. Do not let the model write the source line or bypass the grounding
  check.
- Phase 3 — bridge dry-run preview (23 Dec 2026): `act_organize_files` returns
  `preview: [{from, to}]` for the first 12 planned moves and the existing `planned`
  count. `hook.html` asks the bridge with `confirm: false` BEFORE opening the confirm
  card, renders `WHAT WOULD MOVE` rows (`#auraGhostPrevBox`) and still needs the
  confirm press plus bridge `--live` to move files. With no bridge token the card
  says so instead of showing a blind confirm. `ghost-notes.test.js` covers
  `AuraGhost.organizePreview`, the 12-row cap, the dry-run-first call and the bridge
  contract. Daily audit workflow fix (same day): `push` is limited to `main` and the
  commit step requires `refs/heads/main`, so a release tag push cannot trigger a
  failed audit run on a detached tag.
- Phase 5 — every live figure carries its source and date (24 Dec 2026):
  `aura-backend/freshness.js` exports `sourceMeta(input, checkedAt)` and
  `sourceLine(input, checkedAt)`. They read the same hits or evidence block the answer
  saw, take the source from `source`/`site`, the URL host, or the evidence label, and
  return `{source, url, date, checkedAt, checked, line}`. The line is exactly
  `Source: <source> · <YYYY-MM-DD | date not stated> · checked <YYYY-MM-DD HH:MM UTC>`;
  an undated hit never gets an invented date and no hits means `null`/empty string.
  The non-stream route `POST /v1/chat/completions` computes `FR.sourceMeta` after the
  X-Aura-Live evidence collection and attaches the object as `source` to the JSON reply
  through the existing `res.json` wrapper (stream lane and study/note cards unchanged).
  `hook.html` reads `j.source` in `attempt`/`post`/`ask`, keeps it in
  `window.__auraLastSource`, saves it as `src` in the answer cache,
  clears it at turn start and chat sync, and `watchReplies` paints one `.aura-srcline`
  row (linked when `url` exists) under the newest answer bubble with no duplicate rows.
  Client web-result blocks now include the hit date when the search layer provides one.
  Hardening (24 Dec 2026): only an `http(s)` URL (trimmed, at most 600 chars) is kept
  or linked, and the source label is flattened to one line and cut at 90 chars before
  the row is built or painted.
  An undated hit never borrows a date from unrelated evidence text.
  Checks: `freshness.test.js` section I (8 new), `benchmark.js` two grounding cases
  (27 total), `lessons-route.test.js` real-route source check, and
  `tools/ui-shell-check.js` 35 checks with the source-row render and unsafe-URL case.
  Roadmap: `docs/aura-roadmap.md` Phase 5 marked shipped.

## The on-screen keyboard (7 Dec 2026)

- `#app` is `position:fixed;inset:0`, so it is the LAYOUT viewport. Android shrinks that
  one when the keyboard opens; iOS keeps `innerHeight` and shrinks only `visualViewport`.
  The `aura-keyboard-fit` block in `hook.html` boxes the shell to `visualViewport`
  (`top = vv.offsetTop`, `height = vv.height`) while a text field has focus, so the
  composer is never behind the keyboard. Measured before the fix: composer bottom 618 vs
  441 visible at 360x640 (177px hidden).
- `kb-tight` (box under 300px, i.e. landscape + keyboard) SQUEEZES the top bar to one
  thin tab row instead of hiding it, so Chat/Chats/Settings stay reachable while typing.
- The thread is pinned to the newest message with a settle loop (`settle()`, 6 passes ×
  150ms) because answer text reflows ~400ms after the resize and grew the log by 37px,
  leaving the last message 31px under the composer.
- `reveal()` scrolls the focused field into view after the resize: `.page` panels scroll
  on their own and the browser only reveals fields on FOCUS. Measured: Settings `nameIn`
  354-400 with 352px visible (48px hidden) before the fix.
- `tools/phone-check.js` is the layout gate (`node tools/phone-check.js`); `verify.js`
  runs it as `layout · phone` and prints it as skipped when no Chrome is installed.
  It covers 360x640, 640x360 and 1440x900: greeting/chips, thread scroll, both keyboard
  models, Settings field reveal, the squeezed bar and the overlay focus trap.
- `tools/perf-check.js` measures frame time at 390x844 with 4x CPU throttling. Headless
  Chrome throttles rAF to ~15fps, so `--gate` compares against the first run on the same
  machine (median × 1.6), not against an absolute fps.
- Overlays (`.ov`: command palette, camera, docs) are dialogs: `aria-modal`, Tab cycles
  inside, and closing returns focus to the opener (`aura-overlay-a11y` block).
- The viewport meta carries `interactive-widget=resizes-content`, so Android resizes the
  layout viewport instead of leaving the shell under the keyboard.

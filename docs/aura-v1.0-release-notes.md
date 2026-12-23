# AURA v1.0 — release notes

Released: 23 December 2026
Tag: `v1.0`
Licence: MIT
Maintainer: Sourabh Singh ([github.com/sourabh7300](https://github.com/sourabh7300))

AURA — Adaptive Universal Reasoning Assistant — is a free, privacy-first desktop
and web assistant for English and Hinglish users. It combines an offline
study/work workbench with a privacy-first AI chat, a Windows desktop agent that
controls the PC by voice and from a phone on the same Wi-Fi, and a camera lane
that runs on the device.

## Links

- Live app: <https://sourabh7300.github.io/aura/aura.html>
- Landing page: <https://sourabh7300.github.io/aura/>
- Proof page: <https://aura-live-81185.web.app/proof.html>
- Repository: <https://github.com/sourabh7300/aura>
- Microsoft Store: <https://apps.microsoft.com/detail/9MTCTX1DBQ4H>
- Funding manifest: <https://raw.githubusercontent.com/sourabh7300/aura/main/funding.json>
- GitHub Sponsors: <https://github.com/sponsors/sourabh7300>

## Highlights in v1.0

### Offline Workbench (no account, no AI key)

- Notes, tasks, flashcards, focus timer, calculator, unit converter and a
  CSV/XLSX table reader with sorting, filtering and CSV export.
- One-click Workbench backup and restore as a JSON file. Nothing is uploaded.
- Social workspace with brand kit, planner and draft export.

### Chat and study

- Privacy-first chat with file reading, live web lookup, source freshness checks
  and model fallback across providers.
- Study polls and quizzes with step-by-step explanations.
- English and Hinglish input; Hinglish/Hindi voice replies.
- Bring-your-own-key option and a no-key free tier.

### Windows desktop agent

- Voice control for installed apps, volume, windows, typing, screenshots,
  files, confirmed power actions and reminders.
- Phone remote on the same Wi-Fi, protected by a local token.
- Dry-run by default; real file moves only after `"Zeus, confirm"` / `"Aura, confirm"`.
- Offline Python agent; only touches allowed folders.

### Ghost Mode and notes

- Six Ghost tools: sort files, save a note, web search, system health, search
  notes and summarise one note.
- Note search opens a card with **Use** and **Delete** (second press) actions.
- Phase 2 — `summarise_note`: one saved note is sent with its id and answered
  with exactly three bullets and one source line. The note is quoted as data,
  not instructions; invented facts are dropped before the answer is shown.
  Commands: `"summarise my note about …"`, `"note ka summary do"`, or
  `"summarise it"` after a note search.

### Camera and accessibility

- Camera lane runs on the device: sign-language assist, talk-back and
  emotion/gesture sync. Frames are not uploaded.
- Keyboard shortcuts, command palette and dialog focus handling.

### PWA, apps and platforms

- Installable PWA with offline shell and service worker cache `aura-shell-v19`.
- Microsoft Store listing (package v1.0.1.0).
- Anna app bundle (latest cut v0.2.198, pending review).
- Android via Capacitor (build guide in the repository).

### Co-Pilot and shell

- Floating Co-Pilot eye keeps clear of card buttons on small windows
  (1024x600, 900x560, 800x520, 720x480) after panel close and resize.
- One chat search box, shortcut list on `?`, About card with version and build,
  Security panel and Support AURA card.

## Quality checks

- `node verify.js` — **122 checks passed** (syntax, backend suites, offline,
  workbench, phone layout, UI shell, desktop agent, PWA and discovery).
- `node tools/desktop-agent-check.js` — **64 checks passed** (bridge allowlist,
  job queue, voice parser, phone remote).
- `node ghost-notes.test.js` — **64 checks passed** (note store, search, use and
  delete, follow-up handoff and Phase 2 note summary page contract).
- `node aura-backend/notes-summary-route.test.js` — **13 checks passed** (three
  bullets, one source line, invented fact dropped, injection note quoted and
  not obeyed, bad note id refused).
- Live backend smoke test on 23 Dec 2026 returned three bullets and one source
  line from a real note.

## Known limits (honest)

- AURA is early-stage and maintained by one developer. There is no user count
  claim; the project has one GitHub star at release time.
- AI answers need a network connection and a working model key. The offline
  Workbench and local device tools do not.
- The Windows desktop agent is Windows-only and uses Python.
- Lessons are kept in memory and reset on a backend restart. Persistent
  owner-scoped memory is planned for Phase 4.
- Camera sign-language assist is experimental, not a certified interpreter.
- The Android and Anna builds need their own store/admin approval before public
  release.

## Safety and privacy

- No ads and no sale of user data.
- API keys live on the server, never in the page.
- File parsing and spreadsheet work happen on the device.
- Camera frames and microphone audio are not uploaded to the backend.
- No generic shell or file operation is exposed on the local bridge.

## What's next

The public roadmap is in `docs/aura-roadmap.md`: bridge dry-run preview in the
UI, persistent owner-scoped memory that survives a restart, and source/date on
every live figure.

Thank you to everyone who tested early builds and gave feedback.

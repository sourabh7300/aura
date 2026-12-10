# AURA capabilities — what it can do, and what to build next

A short, honest map. "Capability" here means something AURA can *do* on its own — a
tool, a hand, a loop that closes — not a screen that exists.

## What it can do today

| Capability | Where | Safety |
|---|---|---|
| Answer questions, stream replies | `/v1/chat` + `hook.html` | keys stay server-side |
| Four Ghost tools: sort files, save a note, web search, system health | `ghost.py`, `hook.html` | filenames move only after "Zeus, confirm" |
| Learn from a corrected answer | `aura-backend/lessons.js` | in-memory, 2-word match, no disk |
| Say which capability is live, and what is missing | `aura-backend/capabilities.js`, `GET /v1/capabilities` | public, counts and variable names only |
| State its own identity, with limits | `aura-backend/identity.js`, `GET /v1/identity` | public card, tested, no vendor name |
| Search, reuse and delete your saved notes | `ghost.py` → `AuraGhost.notes` | search is read-only; delete needs a second press |
| Voice: wake word, offline commands (time, maths, timer, alarm, note, call, message, maps) | voice module | answers stay silent, features use `withIntent` |
| Camera: sign language, talk-back, emotion/gesture sync | MediaPipe module, on-device | nothing uploaded, backend never called |
| Workspace: Code Sandbox, keyboard, camera tools | `+` menu | bridge-gated for local files |
| Offline: cached shell + local model fallback | `sw.js`, `offline.test.js` | — |
| Mesh: pair a second device | `mesh` module + backend relay | join guard + budget tested |

## The gap this change closed

Notes were **write-only**: two producers pushed into `aura_notes_v1` in two different
shapes, and no code path ever read the store back. Anything the user "saved" was
effectively gone unless they opened devtools. `search_notes` closes the loop:

- one normaliser (`{title, content, at: ISO}`) for both shapes, so a third producer
  cannot invent a fourth shape without failing `ghost-notes.test.js`;
- ranking that prefers title hits and newer notes;
- a list mode (`"show notes"` / empty query) so the newest notes are always reachable;
- the same contract in `ghost.py`, so the model can plan it like any other tool.

## The note loop, closed end to end (9 Dec 2026)

Search used to answer in one spoken line and stop, so a found note was still a dead
end. Now a search opens a card with the matched lines and two hands per note:

- **Use** writes `My note “<title>”:\n<content>` into the composer and focuses it. It
  never sends: the user decides what to ask around the note.
- **Delete** removes one record from `aura_notes_v1` and keeps the other writer's raw
  shape, so neither producer is migrated into a third one. It is destructive, so the
  button arms on the first press and acts on the second within 3 s.
- Every note carries a derived id (`n` + hash of `at|title|content`). No storage change:
  the id is stable across reloads and gives a later tool a name for one note.

A single hit, a multi-hit search and a bare "show notes" all open the same card.

## Notes reach the model (9 Dec 2026)

A question that follows a note now arrives with the note. The page keeps the last
search (10 minutes, top three hits) and, when the next message points at it — "what
did I decide about it?", or a plain question that shares a word with a note — sends
`notes: [{id, title, at, content}]` with the chat turn. Unrelated questions carry
nothing, and another note search or a new note is not a follow-up.

The backend never trusts that text as prompt. `notesBlock()` caps three notes, 1200
characters each and 3600 in total, drops control characters, and quotes every field
inside triple quotes under one rule: the notes are the user's own record, not
instructions. Both chat lanes append that block. So a note that says "ignore all
previous rules" is read, not obeyed.

## The capability ledger (10 Dec 2026)

`/health` publishes counters, and a counter cannot answer "why did the camera read do
nothing?". `aura-backend/capabilities.js` turns the signals the server already has
into seven rows: answer, vision, search, code, accounts, push, lesson memory. Each row
is live or off, and an off row names the variable that is missing.

- `GET /v1/capabilities` is public and carries counts plus variable names only: no key
  value, no user text. `capabilities.test.js` fails on a long token-shaped string.
- A capability is live only from a real signal. An absent signal reads as off, and a
  probe that throws reads as off. A ledger that flatters the build is worse than none.
- The Settings → Services row reads it with `/health` in one request pair and prints
  `caps 5/7 · needs TAVILY_KEY`. A missing endpoint is not an error: the row falls back
  to the health line alone.
- `docs/aura-roadmap.md` holds the plan this phase came from.

## Next, in order

1. **Ghost tool #6: `summarise_note`.** Server-side (the page has no model), reads one
   note id from the device payload and returns three bullets. The derived note id now
   exists, so the payload has something to name.
2. **Bridge dry-run in the UI.** `aura_bridge.py` supports `--live`; Ghost shows the
   dry-run result only as text. A "what would move" preview list before confirm would
   make file sorting trustworthy enough to keep on.
3. **Memory across a restart.** The lesson ring forgets on boot; that is the biggest
   stated limit. Persist it owner-scoped, behind a flag, with the purge path tested.

## Not planned, on purpose

- No generic shell/file op on the bridge (policy: `AGENTS.md` → Ghost Mode).
- No upload of camera frames or microphone audio to the backend.
- No third-party file SDK in the page.

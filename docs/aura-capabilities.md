# AURA capabilities — what it can do, and what to build next

A short, honest map. "Capability" here means something AURA can *do* on its own — a
tool, a hand, a loop that closes — not a screen that exists.

## What it can do today

| Capability | Where | Safety |
|---|---|---|
| Answer questions, stream replies | `/v1/chat` + `hook.html` | keys stay server-side |
| Four Ghost tools: sort files, save a note, web search, system health | `ghost.py`, `hook.html` | filenames move only after "Zeus, confirm" |
| Search your saved notes (new) | `ghost.py` → `AuraGhost.notes` | read-only, no confirmation |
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

## Next, in order

1. **Notes: open and reuse, not just find.** A result card with the matched lines that
   can (a) drop the note back into the composer as context and (b) delete it. Today the
   search reports; it cannot act on a note. Reuse the confirmation card pattern from
   Ghost Mode; delete is destructive, so it must confirm.
2. **Notes handoff to the model.** `search_notes` currently answers in the page. Pass the
   top three notes as context to `/v1/chat` when the user asks a follow-up ("what did I
   decide about the release?"), with the note text clearly quoted as user data.
3. **Ghost tool #6: `summarise_note`.** Server-side (the page has no model), reads one
   note id from the device payload and returns three bullets. Needs a note id — the
   store has none today, so ids come with item 1.
4. **A capability ledger.** `/health` publishes key counts; nothing publishes *which
   capabilities are live on this client* (bridge connected, mediapipe loaded, offline
   cache ready). One read-only row in Settings would make "why did that not work?"
   answerable without devtools.
5. **Bridge dry-run in the UI.** `aura_bridge.py` supports `--live`; Ghost shows the
   dry-run result only as text. A "what would move" preview list before confirm would
   make file sorting trustworthy enough to keep on.

## Not planned, on purpose

- No generic shell/file op on the bridge (policy: `AGENTS.md` → Ghost Mode).
- No upload of camera frames or microphone audio to the backend.
- No third-party file SDK in the page.

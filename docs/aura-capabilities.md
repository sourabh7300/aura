# AURA capabilities — what it can do, and what to build next

A short, honest map. "Capability" here means something AURA can *do* on its own — a
tool, a hand, a loop that closes — not a screen that exists.

## What it can do today

| Capability | Where | Safety |
|---|---|---|
| Answer questions, stream replies | `/v1/chat` + `hook.html` | keys stay server-side |
| Six Ghost tools: sort files, save a note, web search, system health, search notes, summarise one note | `ghost.py`, `hook.html` | filenames move only after "Zeus, confirm"; note summary is read-only |
| Preview a file sort before moving anything: from → to rows from the bridge dry-run | `aura_bridge.py`, Ghost confirm card | dry-run first; real moves need confirm and bridge `--live` |
| Learn from a corrected answer | `aura-backend/lessons.js` | in-memory, 2-word match, no disk |
| Say which capability is live, and what is missing | `aura-backend/capabilities.js`, `GET /v1/capabilities` | public, counts and variable names only |
| State its own identity, with limits | `aura-backend/identity.js`, `GET /v1/identity` | public card, tested, no vendor name |
| Search, reuse and delete your saved notes | `ghost.py` → `AuraGhost.notes` | search is read-only; delete needs a second press |
| Summarise one saved note: three bullets + one source line | `AuraGhost.notes.summarise` → `/v1/chat/completions` (`note_summary_id`) + `notes-summary.js` | note quoted as data; model bullets checked against the note; no invented fact |
| Voice: wake word, offline commands (time, maths, timer, alarm, note, call, message, maps) | voice module | answers stay silent, features use `withIntent` |
| Camera: sign language, talk-back, emotion/gesture sync | MediaPipe module, on-device | nothing uploaded, backend never called |
| Workspace: Code Sandbox, keyboard, camera tools | `+` menu | bridge-gated for local files |
| Offline: cached shell + local model fallback | `sw.js`, `offline.test.js` | — |
| Mesh: pair a second device | `mesh` module + backend relay | join guard + budget tested |
| Read a spreadsheet as a table: `.xlsx`, `.csv`, `.tsv` with real totals | `hook.html` → data lane | statistics computed on-device; `tools/data-lane-check.js` |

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

## Company data: a spreadsheet is a table, not a paragraph (14 Dec 2026)

An `.xlsx` used to fall through to `readAsText`, so the model received ZIP bytes and
every total was a guess. A `.csv` arrived as raw rows, so a 4,000-row sheet was a wall
no model could add up. Both now go through one digest (`hook.html`, the block marked
`AURA DATA LANE`):

- **No new library.** An `.xlsx` is a ZIP of XML, and the page already unpacks a
  `.docx`. `zipIndex` + `zipEntryText` read `xl/workbook.xml`, the rels map and each
  `xl/worksheets/sheetN.xml`; shared strings, inline strings and numbers are decoded.
- **Statistics computed here, over every row.** Each column reports numeric count, sum,
  mean, min, max, distinct count, blanks, and either every value with its count (12 or
  fewer) or the top three. `₹99.50` and `12%` count as numbers; `North` does not.
- **The sample is labelled a sample.** The first 40 rows ship as `a | b | c`, and the
  digest says how many rows are not listed and that the statistics still cover them. The
  model is told to name the column it quotes and to say when a figure is not there.
- **The header is found, not assumed.** The first of the top ten rows with two or more
  filled cells becomes the header, so a title line or a blank spacer row does not become
  a column, and a two-column sheet is not padded with 22 empty placeholders.
- **The old `.xls` binary is refused with a way out** (`Save As → .xlsx or .csv`),
  instead of being decoded into noise.
- **Check:** `node tools/data-lane-check.js` — builds a real deflate-compressed ZIP in
  Node, runs the shipped reader on it, and asserts the sums (`10+20+30 = 60`), the
  header, the category counts and the CSV quote rules. It is suite `data-lane` in
  `verify.js`, so the deploy gate keeps it green.

**Group totals.** For up to two low-cardinality text columns crossed with up to three
numeric columns, the digest carries the sum and the row count per group, sorted, top
eight: `group totals — Region × Revenue: North 6600 (3 rows) · South 5400 (2 rows)`.
That is the question a company sheet is asked most, and it is answered from every row,
not from the 40-row sample.

**Laptop first.** A heavy job is a desk job. `DESKTOP` (`min-width: 1024px`) raises the
attachment limit from 12 MB to 60 MB and adds the **Open table** button; a phone keeps
the small path, so the phone layout and the Android build are untouched.

**Full table viewer (desktop).** The whole table in one overlay: filter any row, sort by
clicking a column (numbers sort as numbers, not as text), `Show 300 more` pages in, and
`Export filtered CSV` writes exactly the rows on screen. 300 rows paint at a time, so a
large file opens at once instead of freezing the page. Escape or a click outside closes
it. It never uploads anything.

Honest limits: formulas ship as their stored result, not recalculated; the first four
sheets are read; columns past 24 are not listed; and a file over 12 MB is still refused
by the attachment picker on a phone.

### The table is shown back, and handed out (14 Dec 2026)

A total you cannot see is a total you cannot trust. When a table is staged, the
composer draws a card under the file chip: `TABLE READ · 5 rows · 5 columns · sheet Q1
Sales`, the first six rows as a real `<table>`, `+N more rows — all of them are in the
totals`, and two hands — **Download CSV** (UTF-8 with a BOM, quotes only where needed,
so Excel opens it in one click) and **Copy table** (tab separated for a sheet). The rows
are kept on the attachment for this, and nothing leaves the device.

## Shipped — Ghost tool #6: `summarise_note` (23 Dec 2026)

One saved note (with its stable id) is sent with the turn as `note_summary_id` +
`notes[one]`. `aura-backend/notes-summary.js` quotes it inside triple quotes as
reference data, asks the model for exactly three bullets, drops any bullet that
has an invented number or shares no real word with the note, fills missing
bullets from the note's own lines, and builds one source line with the note title
and date. The page shows the three bullets and source line in a summary card.
`node aura-backend/notes-summary-route.test.js` covers the route; the stub keeps
`verify.js` offline-safe.

## Shipped — bridge dry-run preview before confirm (23 Dec 2026)

Ghost Mode used to open its confirmation card with only a summary line. Now it asks
`aura_bridge.py` for a dry run first and shows the real rows — `file → folder/file` —
inside the card under `WHAT WOULD MOVE`, capped at 12 rows plus the total count. The
bridge returns `preview: [{from, to}]` from the same plan it executes; the confirm
press still needs `"Zeus, confirm"` and bridge `--live`. No bridge token means a clear
note in the card, not a blind confirm. `ghost-notes.test.js` checks the row format,
the cap and the dry-run-first call.

## How AURA can outperform general AI tools (honest version)

AURA does not try to win on raw model size. The weights are rented, so a bigger
lab can always train a stronger base model. AURA's edge is the layer around the
model: it acts, computes, cites and stays on the device. That is where a chat
window is weak.

| Job | A plain chat tool | AURA | Edge |
|---|---|---|---|
| Add up a 4,000-row sheet | Sends rows as text; totals are guessed | Statistics and group totals computed on-device over every row; the sample is labelled a sample | Correct sums without a round-trip |
| Read a table back | Prints a paragraph | Staged card with real rows, sort, filter, export CSV, copy table | The result can be checked and reused |
| Move a file | Cannot touch the disk | Dry-run list (`from -> to`) first, real move only after "Zeus, confirm" and bridge `--live` | Action with a visible plan |
| Remember your own notes | Forgets between chats | Search notes, Use / Delete, summary of one note checked against its text | Your record stays yours |
| Answer a live figure | Guesses or stops at a cutoff | Search lane plus one source row: source, date, checked at | A dated claim carries its proof |
| Meet a person who signs or speaks | Typing only | Camera reads signs on-device; Hinglish voice commands work offline | Same answer in more hands |
| Work without internet | Stops | Cached shell plus local model fallback | Keeps working when the net does not |
| Follow a correction | Starts fresh next time | Lesson memory inside the process (7 days, memory only) | Fewer repeated mistakes |
| Say what is broken | Silent | `/v1/capabilities` and `/v1/models` name the missing key or retired model | The user can fix it, not guess |
| Share one session across devices | No | Mesh relay pairs a second device to the same live session | One session, two screens |

**Speed points already in the build.** Heavy number work runs in the page, not on
the server: spreadsheet statistics, camera reads and offline voice commands never
wait on a network call. Answers stream. Five provider lanes plus the reserve brain
fall back when one stalls or a model retires. The mesh and cached shell cut the
round-trips a normal tool needs. These are design choices; no speed number is
claimed here until a test prints one.

**Where AURA cannot win.** Raw reasoning power of a frontier model, training runs,
a large memorised knowledge base, and big-budget brand trust. Do not promise those
in a pitch. Promise the row that the checks above keep green: on-device accuracy,
dated sources, consent before actions, honest status, and a working answer with no
account.

**The one-line pitch.** *AURA is the only assistant you can check: numbers are
computed on your device, every live claim carries its source and date, and every
file move shows its plan before it happens.*

## Next, in order

1. **Memory across a restart.** The lesson ring forgets on boot; that is the biggest
   stated limit. Persist it owner-scoped, behind a flag, with the purge path tested.

## Not planned, on purpose

- No generic shell/file op on the bridge (policy: `AGENTS.md` → Ghost Mode).
- No upload of camera frames or microphone audio to the backend.
- No third-party file SDK in the page.

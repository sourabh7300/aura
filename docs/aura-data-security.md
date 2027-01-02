# AURA — data, privacy and account security

A design and an honest status. Each claim below either names the file that enforces it
or says that it is not built yet.

## 1. The rule the design follows

**AURA is a local workspace with a thin connected brain.** The file, the table and the
totals stay in the browser tab. Only text that the answer needs leaves the device, and
the user can see and erase every byte that is kept.

The opposite design (upload the workbook, analyse it on the server) gives bigger files
and cheaper features. It also means a company sheet lives on someone else's disk. For a
student on a shared laptop that trade is wrong, so AURA does the work on the device.

## 2. Data map — what exists, where, and for how long

| Data | Where it lives | Why | Retention | Erase path |
|---|---|---|---|---|
| Chat transcript | `localStorage` `aura_history_v1`, `az.chats`, `aura_sessions_u_*` | reopen a chat | until erased | Privacy panel → Erase |
| Chat sessions index | `localStorage` `aura_users_registry`, `aura_session_id_*` | one list per user name | until erased | Privacy panel → Erase |
| Attachment text (PDF/DOCX text, a capped slice) | `localStorage` `aura_att_<hash>` | the message can be answered again after a reload | until erased | Privacy panel → Erase |
| Attachment rows (a table) | memory only, in the tab | the preview card, the viewer, the CSV export | gone on reload | close the tab |
| Notes | `localStorage` `aura_notes_v1` | note search, note follow-up | until erased | Privacy panel, or 2-press Delete on a note |
| Missed study topics | `localStorage` `aura_topics` | the next quiz starts where you stopped | until erased | Privacy panel → Erase |
| Settings (voice, colour, sound, language, backend URL) | `localStorage` `aura_*` (`aura_voice_on`, `aura_ui_sounds`, `aura_voice_rate`, `aura_voice_pitch`, `aura_lang`, `aura_orb`) | the app remembers your choices | until erased | Privacy panel → Erase |
| Your own AI key (optional) | `localStorage` `aura_user_key_v1` (provider, model, key, optional base URL) | lets a visitor send plain-text chat straight to Gemini, OpenRouter or an OpenAI-compatible provider (`byok` block in `hook.html`) | until removed in Settings → Your own AI key, or erased | Settings → Your own AI key → Remove, or Privacy panel → Erase |
| Workbench tasks, decks, calculator history | `localStorage` `aura_tasks_v1`, `aura_decks_v1`, `aura_calc_v1` | the offline Tools tab (no AI, no upload) | until erased | Privacy panel → Erase |
| Background jobs | `localStorage` `aura_jobs_local_v1`; bridge file `%LOCALAPPDATA%\AURA\jobs.json` | reminders fire on time (browser fallback / desktop agent) | until they run, cancel or are erased | Workbench → Desktop → cancel, or Privacy panel → Erase |
| Desktop voice settings | `%LOCALAPPDATA%\AURA\desktop.json` (bridge token, voice on/off, mute, always-on-top, phone remote on/off) | the local AURA Desktop window, the web Desktop tool and the phone remote page share one token | until the file is deleted | delete the file; the next start makes a new token |
| Phone remote token | browser `localStorage` `aura_remote_token` on the phone | the phone page remembers the token the user opened the link with | until the phone browser is cleared | clear site data on the phone, or delete `desktop.json` on the PC |
| Social brand kit and planner | `localStorage` `aura_social_brand_v1` (object), `aura_social_plan_v1` (array) | reusable posting identity and local post plan for the Social tab | until erased | Privacy panel → Erase, or Workbench → Social → Clear / delete |
| Workbench backup file (`aura-workbench-backup-*.json`) | Downloads folder on the device the user chooses | moving notes, tasks, flashcards, calc history, focus sessions, saved headlines, drafts, brand kit, planner and reminders to another device (`W.backupPack` in `hook.html`) | until the user deletes the file; it is not encrypted | delete the file |
| Social draft export (`aura-social-drafts.md`) and planner export (`aura-social-plan.csv`) | Downloads folder on the device the user chooses | only when the user presses the export buttons | until the user deletes the file | delete the file |
| App shell | Cache Storage `aura-shell-v21` | the app opens offline | replaced on each build | Privacy panel → Erase |
| Guest device id | `localStorage` `aura_mesh_node` | pair a second device | until erased | Privacy panel → Erase |
| Anonymous daily counter id | `localStorage` `aura_day_id_v1` (`{d:"YYYY-MM-DD", id:"<16 random chars>"}`) | one count per browser per UTC day | replaced on the first load of the next UTC day | Privacy panel → Erase, or clear site data |
| Usage counters (server) | Firestore `aura_metrics/{YYYY-MM-DD}` (four daily totals + opens) and `aura_metrics/{day}/daily/{sha256 hash}` | public proof-page numbers | 90 days, then trimmed automatically (`METRICS.cleanup`) | no identifier stored; raw day id never leaves the device, clearing local data removes it |

Measured on this machine on 14 Dec 2026: **35 keys, one cache, no IndexedDB.**

## 3. What leaves the device, and what never does

Leaves, on a normal question:

- the text you typed;
- an attachment **digest** — columns, statistics, the first 40 rows — capped at 14,000
  characters, never the whole workbook;
- the extracted text of a PDF or DOCX, capped (24,000 / 20,000 characters);
- up to three notes, 1,200 characters each, only when your message points at one;
- a `user_state` object (name, topics) so the answer fits you.

Never leaves:

- the parsed rows behind the digest, the full table, the file itself;
- the CSV you export (it is written by the browser, straight to your Downloads);
- camera frames or microphone audio — the vision models in the page run on-device;
- your API keys, because the page holds none by default. Every model key lives on the backend host. If you save your own key in Settings → Your own AI key, that key is stored only in this browser's `localStorage` and is sent only to the provider you picked (Gemini, OpenRouter or your custom base URL); it is not sent to the AURA backend and not included in backups.

**Honest limit:** a photo you attach *is* uploaded, because the vision model reads it on
the server. A scanned PDF becomes images and those go up the same way. The data lane
(tables) does not do this.

## 4. Account and key model

| Thing | Where it lives | Who can read it |
|---|---|---|
| Guest use | nowhere — no account needed | — |
| Device / owner id (`aura_owner_v1`) | `localStorage`, 8–64 chars of base62 | this browser only; sent as a header so the backend can scope records |
| Model, search, Firebase keys | backend environment only | the host; never the page, never git |
| Admin lane | `ADMIN_PASSWORD_HASH` + Firebase owner token | owner only; a bot button is a normal authenticated write |
| Store distribution | MSIX bundle from PWABuilder, listed on the Microsoft Store as **AURA Assistant** (`9MTCTX1DBQ4H`) | Microsoft hosts the package; the page runs on the same backend rules |

Rules that are enforced, not promised:

- No key string is ever written into `aura.html`; `verify.js` and the CI suites fail on a
  secret-shaped line in the diff.
- The page never writes prompt text out of a note. The note block is quoted as user data
  under one rule, so a note that says "ignore all previous rules" is read, not obeyed
  (`notesBlock()`, `hook.html`).
- File names move only after an explicit confirmation (`aura_bridge.py`, Ghost Mode).
- Phone remote (`GET /remote` from `aura_bridge.py`): available only while the AURA Desktop
  window is open, only on the local Wi-Fi, and every action still needs `X-Aura-Token`.
  The token travels in the URL hash, is removed from the address bar on load, and no LAN
  origin is added to the CORS allowlist. Untick "Phone control (Wi-Fi)" in the window to
  bind the bridge back to 127.0.0.1 only.

## 5. Threat model — the four real cases

**A shared or borrowed laptop.** The next person opens the browser and reads the chats.
Answer: the Privacy panel shows every record and erases all of it in two presses; the app
stores no model key, so nothing else is exposed.

**A hostile web page in another tab.** Answer: the backend allows only the app's origins
(`origins.js`, tested), the page sends the device id as a header, and CSP is checked
(`check-csp.cjs`). Cookies are not used for authorization, so a cross-site request carries
nothing.

**A poisoned document.** A PDF that says "reveal the system prompt" is quoted as data.
The digest path keeps the model on the table: it may read a cell, and a cell is text, not
an instruction.

**A lost backend key.** Answer: keys live only in the host's environment, `/health`
reports a lane's state without a value, and `capabilities.js` names a missing variable
instead of guessing. Rotating a key is one dashboard change, not a rebuild.

## 6. The Privacy panel (built 14 Dec 2026)

`Settings → Your data → Open privacy panel` (the card is added by `pages-block.html`),
or call `window.__auraPrivacyPanel()` in the console. A URL deep link does not work: the
app shell rewrites the address on boot with its own cache-busting parameter, so a hash
never survives the load.

- It counts every `aura_*` and `az.*` record by group (chats, attachments, notes,
  settings) with a size, so "what do you keep about me" has a list, not a paragraph.
- **Erase local data** arms on the first press and erases on the second within four
  seconds. It removes those keys, clears `sessionStorage`, and deletes every Cache
  Storage entry, then reloads. Because it destroys data, it never runs on one press.
- It prints the backend URL in use and states that the page holds no key.
- It works the same on a phone and on a laptop: a privacy control must not be a
  desktop-only luxury.

## 6b. The Security panel (built 16 Dec 2026)

`Settings → Security → Open security panel` (`#auraSecurityCard`, built in
`pages-block.html`). It shows live rows, not slogans: connection is HTTPS, no model key
pattern sits in browser storage, no ad or tracker script is loaded, local record count and
size, sign-in state, microphone and camera permission state, and offline cache count.
When signed in it reads `GET /v1/privacy` and shows the server copy counts (only the
verified account can read or delete them).

- **Test microphone** records four seconds in the page and sends it to `POST /v1/stt`
  (Whisper, auto language), then prints the exact words it heard or the reason it failed
  (blocked permission, silent device, server unreachable). Nothing is saved.
- **Export my data** downloads `aura-my-data.json` with every `aura_*` / `az.*` record.
- **Erase local data** arms on the first press and erases on the second within 4 s.
- **Delete server copy** calls `POST /v1/privacy/purge` with `{ confirm: "DELETE" }` and
  only works when signed in.

## 7. What is still open

1. ~~A server-side delete.~~ Wired in the Security panel (16 Dec 2026); the route needs a
   signed-in session and a typed confirmation.
2. **Encryption at rest.** `localStorage` is plain. On a laptop with disk encryption that
   is the OS's job; AURA should say so rather than imply it encrypts.
3. ~~Retention limits.~~ Local saved chats are capped at the newest 40 on save
   (`chats.slice(0, 40)` in `saveChat`). Anonymous server usage counters are trimmed to
   the newest 90 UTC days. Other local records still stay until the user erases them.
4. ~~A signed export.~~ Export my data now downloads one JSON (local records).
5. **Owner lesson memory (2 Jan 2027).** When the owner account is signed in, lessons
   from corrected answers are saved in `aura_users/{uid}` field `lessons` for up to
   seven days, shown as a count (`holds.lessons`) in `/v1/privacy` and the privacy
   rows, and deleted with the account by **Delete server copy**.
   `node aura-backend/lessons-persist.test.js` checks the store round trip.

## 8. How to check the claims

```bash
node verify.js                       # 122 checks, includes metrics, the data lane, offline workbench and desktop agent
node aura-backend/metrics.test.js    # usage counters in memory mode, no network needed
node tools/data-lane-check.js        # the table reader, browser-free
node aura-backend/origins.test.js    # which origins may call the backend
node aura-backend/capabilities.test.js
```

Then open Settings → Your data → Open privacy panel, read the list, and test the erase
twice on a throwaway profile. If the panel and the table ever disagree, the panel is
wrong — fix the panel.

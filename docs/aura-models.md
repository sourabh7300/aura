# AURA — models, keys and stale knowledge

Short answer to "update all the keys and engines": **the weights are rented, so nothing is
trained here.** What can go stale is the *name* of a model, the *key* behind it, and the
*live data* an answer is built from. Each one has a check.

## 1. What "training" means here

AURA does not own a model. It calls a hosted one. So "train it on current knowledge" is
three separate jobs, and only one of them is real:

| The ask | What is actually possible | Where it lives |
|---|---|---|
| "Teach it today's news" | a live search before the answer, with the date in the prompt | `server.js` `/v1/websearch`, `hook.html` (Tavily lane) |
| "Stop it saying it has a cutoff" | a hard rule in every system prompt, plus a fresh date line | `TIME_PROTO`, `todayLine()` in `hook.html` |
| "Retrain the model itself" | not possible without a training budget and the weights | — |

## 2. Model names rot — the roster check (built 14 Dec 2026)

Google retired `gemini-2.5-flash` for new keys and told callers to move to
`gemini-3.8-flash`. Groq retired every id in one shipped list, and each call started
returning 404, so answers fell to a 550B model nobody chose. A name in the source is a
promise the provider can break.

The backend already asks each provider what the key can use, once an hour
(`groqModels()`, `geminiModels()`), and walks the discovered list first. What was missing
was a way to *see* the drift.

- `aura-backend/roster.js` — pure comparison. Three states, never two: live, **retired**,
  and **not checked** (an empty probe must not slander a working model).
- `GET /v1/models` — public, names only. Compares `PUBLIC_MODELS`, `VISION_MODELS` and
  `NIM_MODELS` with the account's own list and names the retired ids.
- `aura-backend/roster.test.js` — 15 checks, no network, no key. Suite `backend · roster`
  in `verify.js`.

```bash
curl -s https://aura-backend-jomj.onrender.com/v1/models | head -c 600
node aura-backend/roster.test.js
```

Reading the answer: `"checked": false` means the probe did not run in that process (cold
start, or a missing key) — not that everything is dead. The lane `note` now names the
cause (`provider probe failed: HTTP 401 …`, with any `gsk_` text redacted), and
`key-health.js --live` prints that note. `"retired": []` with `"checked": true` is
the green line you want.

**First live run (14 Dec 2026, after the route went out).** It found two real dead ids,
so it was worth building:

- answer lane: `meta-llama/llama-4-scout-17b-16e-instruct` was retired, and it sat in the
  middle of the default chain. The live ids are `openai/gpt-oss-120b`,
  `openai/gpt-oss-20b`, `qwen/qwen3.8-27b`.
- vision lane: `gemini-2.5-flash` and `gemini-2.0-flash` were retired. The account
  offers `gemini-3.8-flash` and `gemini-3.6-flash`.

Those three ids were removed from `PUBLIC_MODELS`, `MODELS`, `VISION_MODELS` and the
Gemini chain in `audio-ws.js`, then published again. The live answer after that is
`"retired": []` on both lanes with `"checked": true`.

`tools/model-roster.js` sends `anthropic-workspace-id` when `ANTHROPIC_WORKSPACE_ID` is
set in `.env`, and now prints the fix line when the key is unscoped instead of only the
provider error.

## 3. Key health

`/health` reports `keysTotal`, `keysLive` and `keyHealth {ok, weak, cooling, dead}`, all
counts. A key that answers `401` is dropped from the pool until it cools; the next call
uses the next key. `keyreport.js` owns the selection so the control room and the real
rotation cannot disagree.

**Live finding (29 Dec 2026):** `/v1/models` ran the Groq list probe with the first bank
key and Groq answered `Invalid API Key`. Public answers still work because Gemini is
tried first and the NIM lane answers next, so the invalid bank keys were never cooled
and `/health` kept saying `3/3 live` — that count means "not cooling", not "proven".
`key-health.js --live` now prints a WARN line for this case. The fix needs a valid
`AI_KEY_PRIMARY` / `AI_KEY_BACKUP` value on Render (or remove the bad values).

**Measured 14 Dec 2026:** 3 keys, 3 live, 0 dead; `search: "tavily"`; vision models
`gemini-3.8-flash`, `gemini-3.7-flash`, `gemini-3.6-flash`, `gemini-3.5-flash`;
`/v1/capabilities` 7/7 live.

**One real gap:** the Claude reserve key is not scoped to a workspace, so that lane
answers `invalid_request_error` and stays off (`claude.workspace: false`). Either add a
workspace id on that key or remove the key; a lane that cannot answer should not be
counted as a reserve.

## 4. How to keep it current

1. When an answer looks old, check `/v1/models` first: a retired id explains it faster
   than a prompt does.
2. Change a model list with `MODELS`, `PUBLIC_MODELS` and `VISION_MODEL` in the host's
   environment, not in the file. The file's list is a seed, not the truth.
3. Never test a model change with a real key in the page. `verify.js` runs the roster and
   the capabilities suites; `roster.test.js` needs no key at all.
4. If a lane is off, `/v1/capabilities` names the missing variable. Fix the variable, not
   the message.

## 5. NIM ladder after the 29 Dec 2026 retirement

NVIDIA returned HTTP 410 for `nvidia/nemotron-3-super-120b-a12b`, while `server.js`
still shipped it in five fallback lists. The public NIM catalogue
(`https://integrate.api.nvidia.com/v1/models`, no key needed) lists these chat ids today:
`nvidia/nemotron-3.5-lightning-30b-a3b`, `nvidia/nemotron-3.5-super-vl-120b-a12b`,
`nvidia/nemotron-3-ultra-550b-a55b`, `nvidia/nemotron-3.5-bolt-e4b`,
`nvidia/nemotron-3-nano-omni-30b-a3b-reasoning`, `nvidia/nemotron-3.5-decision-8b`,
`qwen/qwen4-35b-a3b`, `z-ai/glm-5.3-flash`.

- `NIM_MODELS` in `server.js` is now the only NIM ladder. It replaces the dead id with
  `nvidia/nemotron-3.5-super-vl-120b-a12b`, and the env names `NIM_MODEL_FAST`,
  `NIM_MODEL_BACKUP`, `NIM_MODEL_FLAGSHIP` can override each slot.
- The squad brain loop now sends `chat_template_kwargs: { thinking: false }` (plain retry
  on 400) like the chat lanes, so a reasoning model no longer returns an empty `content`
  at cap 1200.
- `nimModels()` caches the provider list for an hour; `/v1/models` publishes a `nim` lane,
  and `tools/key-health.js --live` prints its live/retired counts and warns on retired ids.
- `aura-backend/nim-models.test.js` (offline, no key) guards the ladder, the flag and both
  readers. Suite `backend · nim-models` in `verify.js`, also run by CI.

## 6. What is not built

- No push alert when a model is retired; `key-health.js --live` (daily audit) warns, and
  `/v1/models` has to be read.
- `FALLBACK_MODELS` in `claude.js` is still a hand-written list, and it cannot be checked
  from here while the key is unscoped. Two of its three ids (`claude-3-7-sonnet-latest`,
  `claude-3-5-sonnet-latest`) are old names; the first entry `claude-sonnet-4-5` is the
  one to keep.
- Groq offers no vision model to this key any more, so `alt.groq` in the vision retry is
  a dead branch. It costs one refused call, not an answer.
- The page does not show the roster; only `/v1/models` and the console do.

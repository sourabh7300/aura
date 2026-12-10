# AURA identity — the one-page sheet for a judge

`GET /v1/identity` returns this card as JSON, with no key and no sign-in. The card
lives in `aura-backend/identity.js`; the prompt, the endpoint and this page use that
one file, so they cannot drift apart.

## What it is

AURA is an independent assistant built by Sourabh Singh. It is not a wrapper around
a named model, and it never presents itself as one. It is voice-first and multimodal:
you speak, sign or show a page, and it answers in your own language and script.

Tagline: *Voice-first, multimodal, self-checking assistant — not a chat wrapper.*

## What it does that a chat box does not

| Pillar | Where it lives |
|---|---|
| Speak or sign the question instead of typing it | `hook.html` |
| Show a page to the camera and get it read, not photocopied | `server.js` |
| Attach a PDF and get every question worked through in order | `server.js` |
| Open the same live session on a second device through the mesh | `mesh.test.js` |
| Keep working offline from the cached shell and local fallback | `sw.js` |
| Refuse a vendor identity leak and rewrite in your script | `server.js` |
| Learn from a corrected answer inside the session | `lessons.js` |
| Ground time-sensitive answers in dated live sources | `freshness.js` |

`node aura-backend/identity.test.js` checks that every named file still exists. If a
pillar is removed from the build, the card fails before a judge sees it.

## The limits, said plainly

- The model weights are rented, not owned. This build cannot retrain them.
- Lessons live in memory only: one process, seven days.
- A stalled provider can slow an answer. The lanes fall back; they do not multiply.
- A live figure is only as good as the source that answered. A missing source is
  said, not filled.

## The score

`node aura-backend/benchmark.js` runs 29 frozen cases from real failures, across six
areas: identity, script, grounding, evidence gate, lesson memory and the identity card.
It needs no key and no network. It prints a score and a grade, and exits 1 below 90%.
A pass means that class of failure is still closed. The score falls when a rule breaks;
add a case only after a real failure, never to lift the number.

`node aura-backend/benchmark.js --json` prints the same result as one object.

## How to check the claims

- `node verify.js` — syntax and every suite.
- `node aura-backend/benchmark.js` — the one score.
- `node aura-backend/answer-guard.test.js` — the vendor-leak and script rules.
- `node aura-backend/lessons-route.test.js` — the lesson loop through the real route.
- `node aura-backend/identity.test.js` — the card matches the build.
- `curl /v1/identity` — the same card from the running server.

## Rules for this file

Keep it short and true. Never add a pillar the build does not keep, never name the
vendor, and put a measured number here only when a test prints it.

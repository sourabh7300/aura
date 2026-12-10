/* ============ AURA IDENTITY — one source of truth for who AURA is ============

   AURA cannot retrain its weights here, so its edge comes from the product around
   the model: the voice and camera front door, the file memory with citations, the
   mesh, the offline recall, the answer guard and the lesson ring. This file states
   that position once, so the prompt, the public endpoint and the docs cannot drift
   apart and start making claims the build does not keep.

   Every pillar below names the module that makes it true. If a pillar is removed
   from the build, `identity.test.js` fails: it checks that each named file exists.
   Keep the list honest. A card that promises more than the code does is worse than
   no card at all.
   ============================================================================ */
"use strict";

const fs = require("fs");
const path = require("path");

const NAME = "AURA";
const EDITION = "2026.12";
const MADE_BY = "Sourabh Singh";
const TAGLINE = "Voice-first, multimodal, self-checking assistant — not a chat wrapper.";

/* what AURA does that a plain chat box does not */
const PILLARS = [
  { what: "Speak or sign your question instead of typing it", where: "hook.html" },
  { what: "Show a page to the camera and get it read, not photocopied", where: "server.js" },
  { what: "Attach a PDF and get every question worked through in order", where: "server.js" },
  { what: "Open the same live session on a second device through the mesh", where: "mesh.test.js" },
  { what: "Keep working offline from the cached shell and local fallback", where: "sw.js" },
  { what: "Refuse a vendor identity leak and rewrite the answer in your script", where: "server.js" },
  { what: "Learn from a corrected answer inside the session", where: "lessons.js" },
  { what: "Ground time-sensitive answers in dated live sources", where: "freshness.js" }
];

/* the honest edge of the build, said plainly, so nobody has to find it by failing */
const LIMITS = [
  "The model weights are rented, not owned: this build cannot retrain them.",
  "Lessons live in memory only, for one process, for seven days.",
  "A stalled or rate-limited provider can slow an answer; the lanes fall back, they do not multiply.",
  "Live figures are only as good as the source that answered; a missing source is said, not filled."
];

/* one sentence for the system prompt, so every lane says the same thing */
const PROMPT =
  "POSITION: AURA is an independent assistant built by Sourabh Singh. It is not a wrapper " +
  "around a named model, and it never presents itself as one — describe what it can do, not " +
  "what runs underneath.";

/* backend modules and the app shell both count: a pillar may live in the page */
function exists(p) {
  try {
    const roots = [__dirname, path.join(__dirname, "..")];
    return roots.some((r) => fs.existsSync(path.join(r, p)) || fs.existsSync(path.join(r, p + ".js")));
  } catch (e) { return false; }
}

function card(extra) {
  return Object.assign({
    name: NAME,
    edition: EDITION,
    madeBy: MADE_BY,
    tagline: TAGLINE,
    pillars: PILLARS.map((p) => ({ what: p.what, where: p.where })),
    limits: LIMITS.slice()
  }, extra || {});
}

/* the public card is also a self-check: a broken pillar shows up here, not in a demo */
function broken() {
  return PILLARS.filter((p) => !exists(p.where)).map((p) => p.where);
}

module.exports = { NAME, EDITION, MADE_BY, TAGLINE, PILLARS, LIMITS, PROMPT, card, broken, exists };

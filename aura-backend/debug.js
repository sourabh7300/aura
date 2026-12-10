/* ============ DEBUG LOG — a failed step must leave a line ============

   The Gemini text lane returned nothing for months because its catch block was
   empty: the error object was dropped and the lane looked merely "busy". This
   helper gives every empty catch a voice, but only under AURA_DEBUG, so a normal
   run stays quiet and a bad one is explainable.

   The place is read from the stack, not typed into each call: a hand-written
   "server.js:230" goes wrong on the next edit above it. Error text can carry a
   request URL with an API key in it, so key-shaped strings are redacted first.
   ============================================================================ */
"use strict";

const SECRET = /((?:key|api_key|token|sig|signature)=)[^&\s"']+/gi;
const KEYISH = /\b(gsk_|sk-|AIza|xai-|hf_)[A-Za-z0-9_-]{6,}/g;

function redact(text) {
  return String(text == null ? "" : text)
    .replace(SECRET, "$1[redacted]")
    .replace(KEYISH, "[redacted]");
}

/* the first frame outside this file, as file.js:line */
function place() {
  const stack = String(new Error().stack || "").split("\n");
  for (let i = 1; i < stack.length; i++) {
    const m = stack[i].match(/\(?([^()\s]+):(\d+):\d+\)?$/);
    if (!m || /[\\/]debug\.js$/.test(m[1])) continue;
    return m[1].split(/[\\/]/).pop() + ":" + m[2];
  }
  return "?";
}

/* every caught error is counted, even when the line is not printed: /health then
   shows that something failed without exposing what or where */
let caught = 0;

function stats() { return { caught }; }

function dbg(e) {
  caught++;
  const flag = process.env.AURA_DEBUG;
  if (!flag || flag === "0") return;
  const detail = (e && (e.message || e)) || "no detail";
  try {
    console.log("[caught] " + place() + " — " + redact(detail).replace(/\s+/g, " ").slice(0, 200));
  } catch (err) { /* logging must never break the caller */ }
}

module.exports = { dbg, redact, stats };

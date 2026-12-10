/* ============ DEBUG LOG — a failed step must leave a line ============

   The Gemini text lane returned nothing for months because its catch block was
   empty: the error object was dropped and the lane looked merely "busy". This
   helper gives every empty catch a voice, but only under AURA_DEBUG, so a normal
   run stays quiet and a bad one is explainable.

   Error text can carry a request URL with an API key in it, so the line redacts
   key-shaped strings before it prints.
   ============================================================================ */
"use strict";

const SECRET = /((?:key|api_key|token|sig|signature)=)[^&\s"']+/gi;
const KEYISH = /\b(gsk_|sk-|AIza|xai-|hf_)[A-Za-z0-9_-]{6,}/g;

function redact(text) {
  return String(text == null ? "" : text)
    .replace(SECRET, "$1[redacted]")
    .replace(KEYISH, "[redacted]");
}

function dbg(where, e) {
  if (process.env.AURA_DEBUG !== "1" && !process.env.AURA_DEBUG) return;
  const detail = e && typeof e === "object"
    ? (typeof e.message === "string" && e.message ? e.message : String(e))
    : String(e == null ? "no detail" : e);
  try {
    console.log("[caught] " + redact(where) + " — " + redact(detail).replace(/\s+/g, " ").slice(0, 200));
  } catch (err) { /* logging must never break the caller */ }
}

module.exports = { dbg, redact };

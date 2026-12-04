/* Conversation-engine regression — no microphone needed.

   The engine itself needs a real AudioContext, a socket and a voice; what CAN be
   proven offline is the part that decides behaviour: where a turn ends, when the
   mic is hearing AURA's own voice, which language the ear follows, how fast it
   reconnects, and that the wiring really replaced the one-shot ears.

   Run: node convo.test.js */
"use strict";

const fs = require("fs");
const vm = require("vm");

const html = fs.readFileSync(__dirname + "/hook.html", "utf8");

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  ok   " + name); }
  else { fail++; console.log("  FAIL " + name + (extra !== undefined ? "  → " + extra : "")); }
}

/* pull only the pure core out of the page: it must keep working with no DOM */
const from = html.indexOf("var CORE = {");
const to = html.indexOf("window.__AuraConvoCore = CORE;", from);
ok("the conversation core exists in the page", from > 0 && to > from);
const src = html.slice(from, to + "window.__AuraConvoCore = CORE;".length);
const sandbox = { window: {}, String, Math, RegExp, Array, Object };
vm.runInNewContext(src, sandbox);
const C = sandbox.window.__AuraConvoCore;

console.log("\nconversation: turn taking");
ok("a turn closes on ~0.9s of silence", C.ENDPOINT_MS === 900, C.ENDPOINT_MS);
ok("a minimum length stops a cough becoming a question", C.MIN_MS >= 300 && C.MIN_MS < C.ENDPOINT_MS);
ok("one turn cannot run past the server's cap", C.MAX_SEC > 0 && C.MAX_SEC <= 20, C.MAX_SEC);
ok("room noise sits under the speech bar", C.speechLevel > 0 && C.speechLevel < 0.1, C.speechLevel);
ok("interrupting needs a louder voice than talking", C.bargeLevel > C.speechLevel * 1.5, C.bargeLevel);

console.log("\nconversation: never answering herself");
ok("a verbatim repeat of her answer is echo", C.echoLike("the capital of france is paris", "The capital of France is Paris.") === true);
ok("the same words in another order are still echo", C.echoLike("paris is the capital of france", "The capital of France is Paris.") === true);
ok("a real new question is not echo", C.echoLike("what is the gold rate today", "The capital of France is Paris.") === false);
ok("a two-word fragment is never treated as echo", C.echoLike("gold rate", "The capital of France is Paris.") === false);
ok("an empty reply cannot match anything", C.echoLike("anything at all here", "") === false);

console.log("\nconversation: speaking in pieces");
const parts = C.sentences("Namaste. Aaj ka rate 72,000 rupees hai. Kuch aur chahiye?");
ok("an answer is split into speakable sentences", parts.length === 3, JSON.stringify(parts));
ok("the first sentence is available immediately", parts[0] === "Namaste.");
ok("a Hindi danda also ends a sentence", C.sentences("pehla vakya। doosra vakya।").length === 2);
ok("blank text speaks nothing", C.sentences("   ").length === 0);

console.log("\nconversation: language and reconnects");
ok("Devanagari switches the ear to Hindi", C.nextLang("नमस्ते कैसे हैं", "en") === "hi");
ok("English switches it back", C.nextLang("what is the rate", "hi") === "en");
ok("an unclear fragment keeps the current ear", C.nextLang("...", "hi") === "hi");
ok("reconnects back off instead of hammering", C.backoff(0) < C.backoff(3), C.backoff(0) + " → " + C.backoff(3));
ok("the backoff is capped", C.backoff(20) === 8000, C.backoff(20));

console.log("\nconversation: the page really uses it");
const block = html.slice(html.indexOf('<script id="aura-convo">'), html.indexOf("</script>", html.indexOf('<script id="aura-convo">')));
ok("the engine owns the mic button", /window\.AuraConvo/.test(html) && /__auraConvo/.test(block));
ok("the old recorder steps aside for it", /if\(window\.AuraConvo\) return;/.test(html));
ok("the voice sheet's Talk button is rebound", /el\("auraSheetTalk"\)/.test(block) && /talk\.onclick/.test(block));
ok("it speaks to the server ear, not a guess", /\/ws\/audio/.test(block) && /type: "start"/.test(block));
ok("it stops speaking when you take the floor", /hush\(\)/.test(block) && /bargeLevel/.test(block));
ok("an interruption is not undone by the rest of the old answer", /C\.interrupted = true/.test(block) && /if \(!C\.interrupted\) say\(piece\)/.test(block));
ok("it streams deltas instead of waiting for the whole answer", /m\.type === "delta"/.test(block));
ok("a transcript is answered by the lane, never re-sent (no double answer)", !/deliver\(/.test(block) && !/askText\(heard\)/.test(block));
ok("the fallback ear is only used when the socket is dead", /fallbackSpeech\(\)/.test(block) && /C\.srMode/.test(block));
ok("minutes are saved for the company use case", /aura_meetings_v1/.test(block) && /action items/.test(block));
ok("no !important anywhere in the new block", !/!important/.test(block));

console.log("");
if (fail) { console.log(fail + " check(s) failed, " + pass + " passed"); process.exit(1); }
console.log("all " + pass + " conversation checks passed");

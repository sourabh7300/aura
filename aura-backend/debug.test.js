/* Debug log checks.

   Run: node debug.test.js
*/
"use strict";
const D = require("./debug");

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  ok " + name); }
  else { fail++; console.log("  FAIL " + name + (extra !== undefined ? " — " + JSON.stringify(extra) : "")); }
}

const real = console.log;
function capture(fn) {
  const lines = [];
  console.log = (...a) => lines.push(a.join(" "));
  try { fn(); } finally { console.log = real; }
  return lines;
}

console.log("count: every caught error is counted, printed or not");
const n0 = D.stats().caught;
ok("stats is a bare count", JSON.stringify(D.stats()) === JSON.stringify({ caught: n0 }), D.stats());

const before = process.env.AURA_DEBUG;
delete process.env.AURA_DEBUG;
ok("silent when AURA_DEBUG is unset", capture(() => D.dbg(new Error("boom"))).length === 0);
ok("a silent catch still counts", D.stats().caught === n0 + 1, D.stats());
process.env.AURA_DEBUG = "0";
ok("silent when AURA_DEBUG is 0", capture(() => D.dbg(new Error("boom"))).length === 0);
ok("a 0 flag still counts", D.stats().caught === n0 + 2, D.stats());

process.env.AURA_DEBUG = "1";
const lines = capture(() => D.dbg(new Error("fetch failed")));
ok("one line with AURA_DEBUG", lines.length === 1, lines);
ok("the line names the place and the cause", /\[caught\] debug\.test\.js:\d+ — fetch failed/.test(lines[0] || ""), lines[0]);
ok("a thrown string is logged too", /boom/.test(capture(() => D.dbg("boom"))[0] || ""));
ok("no error object is not a crash", /no detail/.test(capture(() => D.dbg(null))[0] || ""));
ok("a very long message is cut", capture(() => D.dbg(new Error("a".repeat(500))))[0].length < 260);

console.log("\nredaction: a key never reaches the log");
const u = D.redact("https://api.example.com?key=AIzaSyD-1234567890&q=1");
ok("a query key is redacted", !/AIzaSyD-1234567890/.test(u) && /key=\[redacted\]/.test(u), u);
ok("a bearer-style key is redacted", !/gsk_abcdef123456/.test(D.redact("bad key gsk_abcdef123456 here")));
ok("plain text is kept", D.redact("socket hang up") === "socket hang up");

if (before === undefined) delete process.env.AURA_DEBUG; else process.env.AURA_DEBUG = before;
console.log("\n" + (fail ? "FAILED " + fail + " (" + pass + " passed)" : "all " + pass + " checks passed"));
process.exit(fail ? 1 : 0);

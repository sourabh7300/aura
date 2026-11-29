#!/usr/bin/env node
/* ============================================================
   AURA quantum engine tests — the circuit maths, permanently checked.

   The engine lives in the <script id="aura-quantum-core"> block of hook.html and
   is injected verbatim into aura.html, so this suite loads the REAL shipped block
   (never a copy) into a stubbed window/document and asks it for circuits whose
   answers are known: a Bell pair, a 4-qubit GHZ, Grover's marked state, a bit
   flip. It also pins depth, determinism, the sampled histogram and the compiler.

     node quantum.test.js
   ============================================================ */
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
let pass = 0, fail = 0;

function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  ✓ " + name); }
  else { fail++; console.log("  ✗ " + name + (extra ? "  → " + extra : "")); }
}
function suite(name, body) { console.log("\n" + name); try { body(); } catch (e) { fail++; console.log("  ✗ suite crashed → " + (e && e.message)); } }
function near(a, b, tol) { return Math.abs(Number(a) - Number(b)) <= (tol == null ? 0.01 : tol); }
function blockOf(src, file) {
  const m = src.match(/<script id="aura-quantum-core">([\s\S]*?)<\/script>/);
  if (!m) throw new Error("no quantum core block in " + file);
  return m[1].replace(/\r\n/g, "\n");
}
function read(file) { return fs.readFileSync(path.join(ROOT, file), "utf8"); }

/* ---- load the shipped module in a minimal DOM ---- */
function loadEngine(code) {
  const head = { appendChild() {} };
  const doc = {
    head,
    documentElement: head,
    getElementById() { return null; },
    createElement() { return { id: "", textContent: "" }; },
    querySelector() { return null; }
  };
  const store = {};
  const localStorage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem(k, v) { store[k] = String(v); },
    removeItem(k) { delete store[k]; }
  };
  const win = { performance: performance, setTimeout, clearTimeout };
  win.send = function () { return null; };          /* install() wraps this */
  const run = new Function(
    "window", "document", "localStorage", "navigator", "performance", "fetch",
    "AbortController", "setTimeout", "clearTimeout",
    code + "\nreturn window.__auraQuantumLocal;"
  );
  return run(win, doc, localStorage, { onLine: true }, performance, undefined, undefined, setTimeout, clearTimeout);
}

/* ================= 1. the block shipped in the page ================= */
suite("quantum core ships in hook.html and aura.html", () => {
  let hook = null, shipped = null;
  try { hook = blockOf(read("hook.html"), "hook.html"); } catch (e) { ok("hook.html carries the engine", false, e.message); }
  try { shipped = blockOf(read("aura.html"), "aura.html"); } catch (e) { ok("aura.html carries the engine", false, e.message); }
  ok("hook.html carries the engine", !!hook);
  ok("aura.html carries the engine", !!shipped);
  ok("aura.html is the injected copy (hook.html was re-injected)", !!hook && !!shipped && hook === shipped,
    "run `node .tmp/inject.js`");
  const standalone = (() => {
    try { return blockOf(read("standalone/index.html"), "standalone/index.html"); } catch (e) { return null; }
  })();
  ok("the standalone build carries the same engine (node sync-standalone.js)", !!standalone && standalone === shipped);
});

let Q = null;
const code = (() => { try { return blockOf(read("aura.html"), "aura.html"); } catch (e) { return ""; } })();
try { Q = loadEngine(code); } catch (e) { console.log("\nload failed: " + e.message); }

suite("engine loads", () => {
  ok("__auraQuantumLocal exists", !!Q);
  ok("max qubits is 6", Q && Q.maxQubits === 6);
  ok("compile + run are callable", !!(Q && typeof Q.compile === "function" && typeof Q.run === "function"));
});

if (Q) {
  const sum = p => Object.keys(p).reduce((a, k) => a + p[k], 0);

  /* ================= 2. Bell pair: 50/50, entangled, depth 3 ================= */
  suite("Bell pair — |00> and |11> at 50% each", () => {
    const r = Q.run("bell state", 2048);
    const keys = Object.keys(r.probabilities);
    ok("two measured states", keys.length === 2, keys.join(","));
    ok("states are 00 and 11 (perfect correlation, never 01/10)",
      keys.indexOf("00") >= 0 && keys.indexOf("11") >= 0);
    ok("|00> is 50%", near(r.probabilities["00"], 50, 0.05), String(r.probabilities["00"]));
    ok("|11> is 50%", near(r.probabilities["11"], 50, 0.05), String(r.probabilities["11"]));
    ok("probabilities sum to 100", near(sum(r.probabilities), 100, 0.05), String(sum(r.probabilities)));
    ok("flagged entangled", r.entangled === true);
    ok("reduced purity is 0.5", near(r.purity, 0.5, 0.001), String(r.purity));
    ok("depth 3 (H+CX plus the measurement layer)", r.circuit_depth === 3, String(r.circuit_depth));
    ok("two gates", r.gates.length === 2, String(r.gates.length));
    ok("sampled counts total the shots",
      Object.keys(r.counts).reduce((a, k) => a + r.counts[k], 0) === 2048);
  });

  /* ================= 3. GHZ: 4 qubits, 50/50, deeper ================= */
  suite("GHZ state — 4 qubits, |0000> and |1111> at 50%", () => {
    const r = Q.run("ghz 4 qubits", 2048);
    const keys = Object.keys(r.probabilities);
    ok("four qubits", r.num_qubits === 4, String(r.num_qubits));
    ok("two measured states", keys.length === 2, keys.join(","));
    ok("states are 0000 and 1111", keys.indexOf("0000") >= 0 && keys.indexOf("1111") >= 0);
    ok("|0000> is 50%", near(r.probabilities["0000"], 50, 0.05));
    ok("|1111> is 50%", near(r.probabilities["1111"], 50, 0.05));
    ok("entangled", r.entangled === true);
    ok("depth 5 (one H plus three chained CX)", r.circuit_depth === 5, String(r.circuit_depth));
    ok("purity 0.5", near(r.purity, 0.5, 0.001));
  });

  /* ================= 4. Grover: the marked state takes everything ================= */
  suite("Grover — marked |11> at 100%", () => {
    const r = Q.run("grover search", 2048);
    const keys = Object.keys(r.probabilities);
    ok("one measured state", keys.length === 1, keys.join(","));
    ok("the marked state is 11", keys[0] === "11", keys[0]);
    ok("|11> at 100%", near(r.probabilities["11"], 100, 0.05), String(r.probabilities["11"]));
    ok("amplitudes did the work (not entangled afterwards)", r.entangled === false);
    ok("twelve gates (oracle + diffusion)", r.gates.length === 12, String(r.gates.length));
    ok("depth 8", r.circuit_depth === 8, String(r.circuit_depth));
  });

  /* ================= 5. determinism + sampling ================= */
  suite("determinism and sampling", () => {
    const a = Q.run("bell state", 1024);
    const b = Q.run("bell state", 1024);
    ok("identical counts for an identical question",
      JSON.stringify(a.counts) === JSON.stringify(b.counts));
    const wide = Q.run("bell state", 4096);
    const total = Object.keys(wide.counts).reduce((x, k) => x + wide.counts[k], 0);
    const pct00 = wide.counts["00"] * 100 / total;
    ok("4096 sampled shots land within 2% of theory", near(pct00, 50, 2), pct00.toFixed(2) + "%");
    ok("different prompts stay independent",
      JSON.stringify(Q.run("bit flip", 512).counts) !== JSON.stringify(Q.run("bell state", 512).counts));
  });

  /* ================= 6. compiler + clamp ================= */
  suite("compiler", () => {
    ok("bit flip → one X, |1> only", (() => {
      const r = Q.run("bit flip", 512);
      return Object.keys(r.probabilities).length === 1 && near(r.probabilities["1"], 100, 0.05) && r.circuit_depth === 2;
    })());
    ok("'entangle two qubits' → Bell pair", Q.compile("entangle two qubits").title.indexOf("Bell") === 0);
    ok("'teleport a qubit' → 3-qubit setup", Q.compile("teleport a qubit").num_qubits === 3);
    ok("'rotate the qubit' → an rx rotation", Q.compile("rotate the qubit").gates[0].gate === "rx");
    ok("'deutsch' → balanced algorithm", /Deutsch/.test(Q.compile("deutsch algorithm").title));
    ok("'six qubits' stays at the engine ceiling", Q.compile("six qubits").num_qubits === 6,
      String(Q.compile("six qubits").num_qubits));
  });
}

console.log("\n" + (fail ? "FAILED " + fail + " of " + (pass + fail) : "all " + pass + " quantum checks passed"));
if (fail) process.exitCode = 1;

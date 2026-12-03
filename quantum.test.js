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
function blockById(src, id) {
  const m = src.match(new RegExp('<script id="' + id + '">([\\s\\S]*?)<\\/script>'));
  if (!m) throw new Error("no " + id + " block");
  return m[1].replace(/\r\n/g, "\n");
}
function loadBrain(code) {
  const win = { setTimeout, clearTimeout };
  const doc = { getElementById() { return null; } };
  const run = new Function("window", "document", "localStorage", code + "\nreturn window.__auraQuantumBrain;");
  return run(win, doc, { getItem() { return null; }, setItem() {} });
}

/* ---- load the shipped module in a minimal DOM ---- */
function loadEngineWindow(code) {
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
    code + "\nreturn window;"
  );
  return run(win, doc, localStorage, { onLine: true }, performance, undefined, undefined, setTimeout, clearTimeout);
}
function loadEngine(code) { return loadEngineWindow(code).__auraQuantumLocal; }

/* ================= 1. the block shipped in the page ================= */
suite("quantum core ships in hook.html and aura.html", () => {
  let hook = null, shipped = null;
  try { hook = blockOf(read("hook.html"), "hook.html"); } catch (e) { ok("hook.html carries the engine", false, e.message); }
  try { shipped = blockOf(read("aura.html"), "aura.html"); } catch (e) { ok("aura.html carries the engine", false, e.message); }
  ok("hook.html carries the engine", !!hook);
  ok("aura.html carries the engine", !!shipped);
  ok("aura.html is the injected copy (hook.html was re-injected)", !!hook && !!shipped && hook === shipped,
    "run `node tools/inject.js`");
  const standalone = (() => {
    try { return blockOf(read("standalone/index.html"), "standalone/index.html"); } catch (e) { return null; }
  })();
  ok("the standalone build carries the same engine (node sync-standalone.js)", !!standalone && standalone === shipped);
});

let Q = null, WIN = null;
const code = (() => { try { return blockOf(read("aura.html"), "aura.html"); } catch (e) { return ""; } })();
try { WIN = loadEngineWindow(code); Q = WIN.__auraQuantumLocal; } catch (e) { console.log("\nload failed: " + e.message); }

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

    /* the template used to ignore the qubit count, so "grover 3 qubits" drew a
       2-qubit circuit. Three qubits need two iterations and a 3-qubit oracle. */
    const g3 = Q.run("grover 3 qubits", 2048);
    ok("3-qubit Grover draws three qubits", g3.num_qubits === 3, String(g3.num_qubits));
    const top3 = Object.keys(g3.probabilities).sort((a, b) => g3.probabilities[b] - g3.probabilities[a])[0];
    ok("the marked state is the heaviest one, 111", top3 === "111", top3);
    ok("|111> is amplified past 90%", near(g3.probabilities["111"], 94.5, 4.5), String(g3.probabilities["111"]));
    ok("two iterations carry a CCX oracle", g3.gates.filter(g => g.gate === "ccx").length === 4, String(g3.gates.filter(g => g.gate === "ccx").length));
  });

  ok("the spoken analysis ranks states by weight, not by name",
    /function localAnalysis[\s\S]{0,400}?\.sort\(function\(a, b\)\{/.test(code), String(code.length));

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
    ok("a named template is marked exact (the AI lane is skipped)", Q.run("bell state", 64).exact === true);
    ok("the generic fallback is not exact (the lane may refine it)", Q.run("something odd about qubits", 64).exact === false);
    ok("'six qubits' stays at the engine ceiling", Q.compile("six qubits").num_qubits === 6,
      String(Q.compile("six qubits").num_qubits));
  });
}

  /* ================= 7. the modern algorithm set ================= */
  suite("Deutsch–Jozsa, Bernstein–Vazirani, QFT, cat state", () => {
    const keys = r => Object.keys(r.probabilities);

    const dj = Q.run("deutsch-jozsa", 1024);
    ok("DJ is a 4-qubit circuit (3 input + 1 ancilla)", dj.num_qubits === 4, String(dj.num_qubits));
    ok("DJ leaves the input register at 100 (q0 = 1) on every shot",
      keys(dj).every(k => /^[01]001$/.test(k)), keys(dj).join(","));
    ok("DJ ancilla stays balanced", keys(dj).length === 2, keys(dj).join(","));

    const bv = Q.run("bernstein-vazirani", 1024);
    ok("BV recovers the secret 101 exactly", keys(bv).every(k => /^[01]101$/.test(k)), keys(bv).join(","));
    ok("BV uses 10 gates (X + 4H + 2 CX + 3H)", bv.gates.length === 10, String(bv.gates.length));

    const qft = Q.run("qft circuit", 1024);
    ok("QFT of |000> is uniform over 8 states", keys(qft).length === 8, keys(qft).join(","));
    ok("each QFT state is 12.5%", keys(qft).every(k => near(qft.probabilities[k], 12.5, 0.1)), keys(qft).map(k => qft.probabilities[k]).join(","));
    /* QFT|000> = (|0>+|1>)/√2 on every wire — uniform, but still a PRODUCT state */
    ok("QFT of |000> stays a product state", qft.entangled === false, String(qft.purity));

    const cat = Q.run("cat state", 1024);
    ok("cat state is |000> and |111> only", keys(cat).join(",") === "000,111" || keys(cat).join(",") === "111,000", keys(cat).join(","));
    ok("cat state is 50/50 and entangled", near(cat.probabilities["000"], 50, 0.1) && near(cat.probabilities["111"], 50, 0.1) && cat.entangled === true);
  });

/* ================= 8. Bloch readout, noise model, gate trace ================= */
if (Q) suite("Bloch vectors, depolarising noise and the gate trace", () => {
  const one = Q.run("bit flip", 512);
  ok("|1> sits at z = -1", near(one.bloch[0].z, -1, 0.001), String(one.bloch[0].z));
  ok("x and y are zero on a basis state", near(one.bloch[0].x, 0, 0.001) && near(one.bloch[0].y, 0, 0.001));
  ok("|1> has |r| = 1", near(one.bloch[0].r, 1, 0.001), String(one.bloch[0].r));
  ok("|1> sits at \u03b8 = 180\u00b0", near(one.bloch[0].theta, 180, 0.1), String(one.bloch[0].theta));

  const plus = Q.run("superposition 1 qubit", 512);
  ok("H lands on the +x point", near(plus.bloch[0].x, 1, 0.001), String(plus.bloch[0].x));
  ok("the +x point has zero z", near(plus.bloch[0].z, 0, 0.001), String(plus.bloch[0].z));
  ok("|+> sits at \u03b8 = 90\u00b0, \u03c6 = 0\u00b0", near(plus.bloch[0].theta, 90, 0.1) && near(plus.bloch[0].phi, 0, 0.1),
    plus.bloch[0].theta + "\u00b0/" + plus.bloch[0].phi + "\u00b0");
  ok("a single qubit carries |r| = 1", near(plus.bloch[0].r, 1, 0.001), String(plus.bloch[0].r));

  const bell = Q.run("bell state", 512);
  ok("a Bell pair has two Bloch vectors", bell.bloch.length === 2, String(bell.bloch.length));
  ok("each half of a Bell pair is maximally mixed (|r| = 0)",
    bell.bloch.every(b => near(Math.sqrt(b.x*b.x + b.y*b.y + b.z*b.z), 0, 0.002)),
    bell.bloch.map(b => b.x + "," + b.y + "," + b.z).join(" | "));
  ok("a mixed half has no sphere angles", bell.bloch.every(b => b.r === 0 && b.theta === null), JSON.stringify(bell.bloch));

  ok("a clean request carries no noise model", bell.noise === null, JSON.stringify(bell.noise));
  ok("the trace has one row per gate", bell.trace.length === 2, String(bell.trace.length));
  ok("the first row is the Hadamard on q0", /^H q0$/.test(bell.trace[0].g), bell.trace[0].g);
  ok("after H two states carry weight", bell.trace[0].states === 2, String(bell.trace[0].states));
  ok("after CX the amplitude is 1/sqrt2", near(bell.trace[1].amp, 0.707, 0.001), String(bell.trace[1].amp));

  const noisy = Q.run("bell state with noise", 2048);
  ok("a noisy request carries the depolarising model", !!noisy.noise && noisy.noise.p === 0.02, JSON.stringify(noisy.noise));
  ok("two gates at 2% keep 96.04% of the weight", near(noisy.noise.mix, 0.0396, 0.0005), String(noisy.noise.mix));
  ok("the ideal histogram stays untouched (50/50)",
    near(noisy.probabilities["00"], 50, 0.05) && near(noisy.probabilities["11"], 50, 0.05),
    JSON.stringify(noisy.probabilities));
  ok("the noisy histogram sits beside it with all four states",
    !!noisy.noise.probabilities && Object.keys(noisy.noise.probabilities).length === 4,
    Object.keys(noisy.noise.probabilities || {}).join(","));
  ok("noise leaks weight onto 01 and 10 in the noisy histogram",
    Object.keys(noisy.noise.probabilities).indexOf("01") >= 0 && Object.keys(noisy.noise.probabilities).indexOf("10") >= 0,
    Object.keys(noisy.noise.probabilities).join(","));
  ok("|00> only loses half a point: 49.01% noisy against 50% ideal",
    near(noisy.noise.probabilities["00"], 49.01, 0.05) && near(noisy.probabilities["00"], 50, 0.05),
    noisy.noise.probabilities["00"] + " vs " + noisy.probabilities["00"]);
  ok("a Bell pair's reduced purity stays 0.5 under depolarising noise", near(noisy.noise.purity, 0.5, 0.002), String(noisy.noise.purity));
  ok("the ideal purity is reported separately", near(noisy.purity, 0.5, 0.002), String(noisy.purity));

  const flip = Q.run("bit flip with noise", 1024);
  ok("one gate at 2% leaves |1> at 99% in the noisy histogram", near(flip.noise.probabilities["1"], 99, 0.05), String(flip.noise.probabilities["1"]));
  ok("the ideal histogram still says 100%", near(flip.probabilities["1"], 100, 0.05), String(flip.probabilities["1"]));
  ok("a pure state turns mixed (purity 0.9802)", near(flip.noise.purity, 0.9802, 0.001), String(flip.noise.purity));
  ok("the trace keeps the single gate", flip.trace.length === 1, String(flip.trace.length));
});

/* ================= 9. the quantum brain ================= */
let BRAIN = null;
try { BRAIN = loadBrain(blockById(read("aura.html"), "aura-quantum-brain")); } catch (e) { console.log("\nbrain load failed: " + e.message); }

suite("quantum brain ships and answers from fixed text", () => {
  let hookBrain = null, standBrain = null;
  try { hookBrain = blockById(read("hook.html"), "aura-quantum-brain"); } catch (e) {}
  try { standBrain = blockById(read("standalone/index.html"), "aura-quantum-brain"); } catch (e) {}
  ok("hook.html carries the brain", !!hookBrain);
  ok("standalone carries the same brain", !!standBrain && standBrain === hookBrain);
  ok("the brain loaded", !!BRAIN);
  if (!BRAIN) return;

  ok("thirty-one topics are curated", BRAIN.topics.length === 31, String(BRAIN.topics.length));
  const mech = BRAIN.answer("quantum mechanics kya hai");
  ok("'quantum mechanics kya hai' → the mechanics entry", !!mech && mech.id === "mechanics", mech && mech.id);
  ok("the answer carries references", !!mech && /Nielsen|Feynman|Preskill/.test(mech.refs), mech && mech.refs);
  ok("the answer suggests a circuit to try", !!mech && /banao|circuit|state/i.test(mech.demo), mech && mech.demo);
  ok("'superposition kya hai' → superposition", (BRAIN.answer("superposition kya hai") || {}).id === "superposition");
  ok("'explain entanglement' → entanglement", (BRAIN.answer("explain entanglement") || {}).id === "entanglement");
  ok("'shor algorithm kya hai' → shor", (BRAIN.answer("shor algorithm kya hai") || {}).id === "shor");
  ok("'quantum ml kya hai' → qml", (BRAIN.answer("quantum machine learning kya hai") || {}).id === "qml");

  ok("a build request is left to the circuit engine", BRAIN.answer("bell state banao") === null);
  ok("a bare circuit name is left to the engine", BRAIN.answer("ghz 4 qubits") === null);
  ok("a bare quantum word is left to the engine", BRAIN.answer("quantum entanglement") === null);
  ok("a movie title is not quantum", BRAIN.answer("quantum of solace movie") === null);
  ok("an unrelated question is not claimed", BRAIN.answer("who won the match") === null);

  const probes = [
    ["quantum mechanics kya hai", "mechanics"], ["superposition kya hai", "superposition"],
    ["explain entanglement", "entanglement"], ["qubit vs bit difference", "qubit"],
    ["measurement collapse kya hai", "measurement"], ["decoherence kya hai", "decoherence"],
    ["quantum gates kya hai", "gates"], ["shor algorithm kya hai", "shor"],
    ["grover kya hai", "grover"], ["bloch sphere kya hai", "bloch"],
    ["teleportation kya hai", "teleport"], ["error correction kya hai", "qec"],
    ["quantum machine learning kya hai", "qml"], ["bell chsh kya hai", "bell"],
    ["interference kya hai", "interference"], ["quantum advantage kya hai", "advantage"],
    ["vqe kya hai", "vqe"], ["qaoa kya hai", "qaoa"], ["bb84 kya hai", "qkd"],
    ["nisq kya hai", "nisq"], ["no-cloning theorem kya hai", "nocloning"],
    ["quantum chemistry kya hai", "simulation"], ["quantum sensing kya hai", "sensing"],
    ["post quantum cryptography kya hai", "postquantum"], ["annealing kya hai", "annealing"],
    ["topological qubit kya hai", "topology"],
    /* the quantum-AI layer: models, training, and how the app itself works */
    ["how does ai work with quantum", "aiwork"],
    ["quantum ai ke saath kaise kaam karta hai", "aiwork"],
    ["how to train a quantum model", "training"],
    ["parameter shift rule kya hai", "training"],
    ["barren plateau kya hai", "barren"],
    ["quantum kernel kya hai", "kernel"],
    ["angle encoding kya hai", "encoding"]
  ];
  const missed = probes.filter(p => (BRAIN.answer(p[0]) || {}).id !== p[1]);
  ok("every topic answers its own question", missed.length === 0, missed.map(p => p[0] + "→" + ((BRAIN.answer(p[0]) || {}).id || "null")).join(" | "));
  ok("every body is at least 200 characters (not a stub)",
    probes.every(p => { const a = BRAIN.answer(p[0]); return a && a.body.length > 200; }));
  ok("every body cites a source",
    probes.every(p => { const a = BRAIN.answer(p[0]); return a && /19\d\d|20\d\d|Nielsen|Preskill|Feynman|Qiskit|NIST/.test(a.refs); }));
  /* the citations were checked against the real tables of contents and papers:
     the retired Qiskit Textbook may not be named, and each corrected section
     number is pinned so it cannot drift back */
  const cited = probes.map(p => BRAIN.answer(p[0])).filter(Boolean);
  ok("no citation names the retired Qiskit Textbook",
    cited.every(a => !/Qiskit textbook/i.test(a.refs)),
    cited.filter(a => /Qiskit textbook/i.test(a.refs)).map(a => a.id).join(","));
  ok("entanglement cites the Bell-state section §1.3.6, not the teleportation one",
    /§1\.3\.6/.test((BRAIN.answer("explain entanglement") || {}).refs || ""));
  ok("teleportation cites Nielsen & Chuang §1.3.7",
    /§1\.3\.7/.test((BRAIN.answer("teleportation kya hai") || {}).refs || ""));
  ok("the qubit entry cites Preskill chapter 2",
    /ch\. 2/.test((BRAIN.answer("qubit vs bit difference") || {}).refs || ""));
  ok("decoherence cites Nielsen & Chuang §8.3 and Preskill chapter 3",
    /§8\.3/.test((BRAIN.answer("decoherence kya hai") || {}).refs || "") &&
    /ch\. 3/.test((BRAIN.answer("decoherence kya hai") || {}).refs || ""));
  ok("Shor cites §5.3 and the RSA-2048 resource estimate",
    /§5\.3/.test((BRAIN.answer("shor algorithm kya hai") || {}).refs || "") &&
    /Gidney/.test((BRAIN.answer("shor algorithm kya hai") || {}).refs || ""));
  ok("the QKD entry no longer cites NIST IR 8105 (that report is about PQC)",
    !/8105/.test((BRAIN.answer("bb84 kya hai") || {}).refs || ""));

  /* the AI-facing entries carry real depth, not a slogan */
  const deep = ["qml", "aiwork", "training", "barren", "kernel", "encoding"];
  const deepMissed = deep.filter(id => {
    const a = probes.map(p => BRAIN.answer(p[0])).filter(x => x && x.id === id)[0];
    return !a || a.body.length < 600;
  });
  ok("every quantum-AI topic is written out in depth", deepMissed.length === 0,
    deepMissed.map(id => id + ":" + JSON.stringify(probes.map(p => BRAIN.answer(p[0])).filter(x => x && x.id === id)[0])).join(" | "));
  ok("qml names the three sources a reader can check",
    /Cerezo/.test((BRAIN.answer("quantum machine learning kya hai") || {}).refs || "") &&
    /Benedetti/.test((BRAIN.answer("quantum machine learning kya hai") || {}).refs || "") &&
    /Schuld/.test((BRAIN.answer("quantum machine learning kya hai") || {}).refs || ""));
  ok("barren plateaus cite McClean 2018 Nature Communications 9, 4812",
    /Nat\. Commun\. 9, 4812/.test((BRAIN.answer("barren plateau kya hai") || {}).refs || ""));
  ok("kernels cite Havlicek 2019 Nature 567, 209-212",
    /Nature 567, 209/.test((BRAIN.answer("quantum kernel kya hai") || {}).refs || ""));
  ok("the aiwork entry says who computes the numbers",
    /statevector|state vector/.test((BRAIN.answer("how does ai work with quantum") || {}).body || ""));
  ok("a plain non-quantum question is never answered by the quantum brain",
    BRAIN.answer("how to train a cat") === null && BRAIN.answer("what is a kernel in linux") === null);

  ok("'grover kya hai' is explained but 'grover banao' builds",
    (BRAIN.answer("grover kya hai") || {}).id === "grover" && BRAIN.answer("grover banao") === null);
});

/* ================= 10. the busy queue ================= */
suite("the busy queue runs each question exactly once", () => {
  const seam = WIN && WIN.__auraQuantumQueue;
  ok("the queue seam ships with the page", !!(seam && typeof seam.create === "function"));
  ok("the wrapper no longer retries on a timer", !/tries\s*<=\s*10/.test(code) && !/__queued/.test(code));
  if (!seam) return;

  const calls = [];
  const finishRun = [];
  const q = seam.create(function (text) {
    calls.push(text);
    const waiting = [];
    finishRun.push(function () { waiting.splice(0).forEach(fn => fn()); });
    return { then: function (done) { waiting.push(done); } };   /* a thenable the test releases by hand */
  });

  q.send("bell state");
  ok("the first question starts at once", calls.length === 1 && calls[0] === "bell state", calls.join(" | "));
  ok("the queue reports itself busy", q.busy() === true);

  q.send("ghz 3 qubits");
  ok("a question asked mid-run waits instead of running", calls.length === 1 && q.pending().length === 1, calls.join(" | "));
  q.send("ghz 3 qubits");
  ok("the same question is queued only once", q.pending().length === 1, q.pending().join(" | "));

  q.send("qft circuit");
  q.send("grover search");
  ok("the queue is capped at " + seam.max + " entries", q.pending().length === seam.max, q.pending().join(" | "));
  ok("the newest question takes the last slot", q.pending().indexOf("grover search") >= 0, q.pending().join(" | "));

  finishRun[0]();
  ok("exactly one queued question starts when the card ends", calls.length === 2 && calls[1] === "qft circuit", calls.join(" | "));
  ok("the rest keep waiting", q.pending().length === 1, q.pending().join(" | "));

  finishRun[1]();
  ok("the last one runs and the queue empties", calls.length === 3 && calls[2] === "grover search" && q.pending().length === 0, calls.join(" | "));

  finishRun[2]();
  ok("nothing ran twice: three questions, three runs", calls.length === 3, calls.join(" | "));
  ok("busy clears when the last card finishes", q.busy() === false);
});

/* ================= 11. the card and its analysis agree ================= */
suite("the card and its analysis always describe the same numbers", () => {
  const P = WIN && WIN.__auraQuantumPick;
  ok("the card/words seam ships with the page", !!(P && typeof P.pick === "function" && typeof P.render === "function"));
  if (!P) return;

  /* every percent printed in a bar, and every percent said in the sentence */
  const cardPercents = html => Array.from(String(html).matchAll(/class="aqc-pct">([\d.]+)%</g)).map(m => Number(m[1]));
  const spokenPercents = text => Array.from(String(text || "").matchAll(/([\d.]+)%/g)).map(m => Number(m[1]));
  const agree = (html, text) => {
    const bars = cardPercents(html);
    if (!bars.length) return false;
    return spokenPercents(text).every(v => bars.some(c => Math.abs(c - v) <= 0.5));
  };

  /* THE REPORTED CASE: the API answers with a different distribution */
  const localBell = Q.run("bell state", 1024);
  const driftedAPI = {
    title: "Bell (drifted)", num_qubits: 2, circuit_depth: 3, shots: 1024, engine: "server statevector",
    gates: [{ gate: "h", targets: [0] }, { gate: "h", targets: [1] }],
    probabilities: { "00": 25, "01": 25, "10": 25, "11": 25 },
    analysis: "All four outcomes get 25% each, so the two qubits are independent."
  };
  const pickedDrift = P.pick(localBell, driftedAPI, "aura");
  ok("a mismatched API distribution never replaces an exact card", pickedDrift === localBell);
  ok("the API's 25% never reaches the words", spokenPercents(pickedDrift.analysis).indexOf(25) < 0, pickedDrift.analysis);
  const wrapDrift = { innerHTML: "" };
  P.render(wrapDrift, pickedDrift);
  ok("the card keeps its exact 50/50 bars", cardPercents(wrapDrift.innerHTML).join(",") === "50,50", cardPercents(wrapDrift.innerHTML).join(","));
  ok("the rendered card and its analysis agree", agree(wrapDrift.innerHTML, pickedDrift.analysis),
    cardPercents(wrapDrift.innerHTML).join(",") + " vs " + spokenPercents(pickedDrift.analysis).join(","));

  /* the same numbers: the API may speak, and the words match the bars */
  const matchedAPI = {
    title: "Bell State Entanglement", num_qubits: 2, circuit_depth: 3, shots: 1024, engine: "server statevector",
    gates: [{ gate: "h", targets: [0] }, { gate: "cx", controls: [0], targets: [1] }],
    probabilities: { "00": 50, "11": 50 },
    analysis: "Measuring both qubits yields |00> and |11> at 50% each, never the mixed states."
  };
  const pickedGood = P.pick(Q.run("bell state", 1024), matchedAPI, "aura");
  ok("matching API words are used", /never the mixed states/.test(pickedGood.analysis), pickedGood.analysis);
  const wrapGood = { innerHTML: "" };
  P.render(wrapGood, pickedGood);
  ok("matching words and bars still agree", agree(wrapGood.innerHTML, pickedGood.analysis));

  /* a generic prompt shows the API's circuit, and the page writes words for its numbers */
  const generic = Q.run("superposition 2 qubits", 1024);
  ok("the generic fallback is not an exact template", generic.exact === false);
  const genericAPI = {
    title: "Two-Qubit Superposition", num_qubits: 2, circuit_depth: 2, shots: 1024, engine: "server statevector",
    gates: [{ gate: "h", targets: [0] }, { gate: "h", targets: [1] }],
    probabilities: { "00": 25, "01": 25, "10": 25, "11": 25 }
  };
  const pickedGeneric = P.pick(generic, genericAPI, "aura");
  ok("a generic prompt shows the API's circuit", pickedGeneric === genericAPI);
  const wrapGeneric = { innerHTML: "" };
  P.render(wrapGeneric, pickedGeneric);
  ok("words are written from the numbers that are drawn",
    spokenPercents(pickedGeneric.analysis).length > 0 && agree(wrapGeneric.innerHTML, pickedGeneric.analysis), pickedGeneric.analysis);

  /* and the zeus voice is held to the same rule */
  const zeus = P.analysis("zeus", { title: "Bell", num_qubits: 2, circuit_depth: 3, shots: 1024, probabilities: { "00": 50, "11": 50 }, entangled: true });
  ok("the zeus sentence quotes only the card's numbers", /50%/.test(zeus) && !/25%/.test(zeus), zeus);
});

console.log("\n" + (fail ? "FAILED " + fail + " of " + (pass + fail) : "all " + pass + " quantum checks passed"));
if (fail) process.exitCode = 1;

#!/usr/bin/env node
/* ============================================================
   AURA verify.js — the deploy gate.

     node verify.js            syntax-check every backend file, run every suite
     node verify.js --quiet    same, but only failures print a body

   publish-all.js runs this before it touches a single destination, so a red
   suite can never reach GitHub Pages, Render, Firebase or Anna. It is plain
   Node with no dependencies: one line per check (✓/✗ + ms), a tail of the
   output for anything that fails, and exit 1 if a single check is red.
   ============================================================ */
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const BACKEND = path.join(ROOT, "aura-backend");
const quiet = process.argv.includes("--quiet");

/* ---------- 1. syntax: every backend .js parses ---------- */
function checkSyntax() {
  const out = [];
  let files = [];
  try {
    files = fs.readdirSync(BACKEND).filter(f => f.endsWith(".js") && !/^\./.test(f)).sort();
  } catch (e) {
    return [{ name: "syntax · aura-backend", ok: false, ms: 0, detail: "cannot read aura-backend/", output: String(e.message || e) }];
  }
  for (const f of files) {
    const t0 = Date.now();
    const r = spawnSync(process.execPath, ["--check", path.join(BACKEND, f)], { encoding: "utf8" });
    out.push({
      name: "syntax · " + f,
      ok: r.status === 0,
      ms: Date.now() - t0,
      output: ((r.stdout || "") + (r.stderr || "")).trim()
    });
  }
  return out;
}

/* ---------- 2. suites: the promises this app makes ---------- */
const SUITES = [
  { name: "aura", cwd: ROOT, file: "aura.test.js" },
  { name: "offline", cwd: ROOT, file: "offline.test.js" },
  { name: "squad", cwd: ROOT, file: "squad.test.js" },
  { name: "voice-mode", cwd: ROOT, file: "voice-mode.test.js" },
  { name: "conversation", cwd: ROOT, file: "convo.test.js" },
  { name: "mesh", cwd: ROOT, file: "mesh.test.js" },
  { name: "freshness", cwd: ROOT, file: "freshness-retrieval.test.js" },
  { name: "voice-regress", cwd: ROOT, file: "voice-regress.test.js" },
  { name: "user-profile", cwd: ROOT, file: "user-profile.test.js" },
  { name: "roster-guard", cwd: ROOT, file: "roster-guard.test.js" },
  { name: "quantum", cwd: ROOT, file: "quantum.test.js" },
  { name: "copilot", cwd: ROOT, file: "copilot.test.js" },
  { name: "ghost-notes", cwd: ROOT, file: "ghost-notes.test.js" },
  { name: "namecheck", cwd: ROOT, file: "tools/namecheck.js" },
  { name: "backend · answer-guard", cwd: BACKEND, file: "answer-guard.test.js" },
  { name: "backend · freshness", cwd: BACKEND, file: "freshness.test.js" },
  { name: "backend · knowledge", cwd: BACKEND, file: "knowledge.test.js" },
  { name: "backend · study", cwd: BACKEND, file: "study.test.js" },
  { name: "lucid-ai", cwd: ROOT, file: "lucid-ai.test.js" },
  { name: "backend · search-focus", cwd: BACKEND, file: "search-focus.test.js" },
  { name: "backend · social", cwd: BACKEND, file: "social.test.js" },
  { name: "backend · tavily-keys", cwd: BACKEND, file: "tavily-keys.test.js" },
  { name: "backend · autonomy-cycle", cwd: BACKEND, file: "autonomy-cycle.test.js" },
  { name: "backend · evidence-gate", cwd: BACKEND, file: "evidence-gate.test.js" },
  { name: "backend · integrations", cwd: BACKEND, file: "integrations.test.js" },
  { name: "backend · quantum-lane", cwd: BACKEND, file: "quantum.test.js" },
  { name: "backend · control-room", cwd: BACKEND, file: "admin.test.js" },
  { name: "backend · bot-desk", cwd: BACKEND, file: "botdesk.test.js" },
  { name: "backend · security", cwd: BACKEND, file: "security.test.js" },
  { name: "backend · keyreport", cwd: BACKEND, file: "keyreport.test.js" },
  { name: "backend · versions", cwd: BACKEND, file: "versions.test.js" },
  { name: "backend · origins", cwd: BACKEND, file: "origins.test.js" },
  { name: "backend · identity", cwd: BACKEND, file: "identity.test.js" },
  { name: "backend · capabilities", cwd: BACKEND, file: "capabilities.test.js" },
  { name: "backend · scorecard", cwd: BACKEND, file: "scorecard.test.js" },
  { name: "backend · benchmark", cwd: BACKEND, file: "benchmark.js" },
  { name: "backend · source-stamp", cwd: BACKEND, file: "source-stamp.test.js" },
  { name: "backend · debug", cwd: BACKEND, file: "debug.test.js" }
];

function checkSuites() {
  const out = [];
  for (const s of SUITES) {
    const file = path.join(s.cwd, s.file);
    if (!fs.existsSync(file)) {
      out.push({ name: "suite · " + s.name, ok: false, ms: 0, detail: "missing " + s.file });
      continue;
    }
    const t0 = Date.now();
    const r = spawnSync(process.execPath, [s.file], { cwd: s.cwd, encoding: "utf8" });
    out.push({
      name: "suite · " + s.name,
      ok: r.status === 0,
      ms: Date.now() - t0,
      output: ((r.stdout || "") + (r.stderr || "")).trim()
    });
  }
  return out;
}

/* ---------- 3. the standalone copy must match aura.html ---------- */
function checkStandalone() {
  const t0 = Date.now();
  const script = path.join(ROOT, "sync-standalone.js");
  if (!fs.existsSync(script)) return [];
  const r = spawnSync(process.execPath, [script, "--check"], { cwd: ROOT, encoding: "utf8" });
  return [{
    name: "build · standalone copy",
    ok: r.status === 0,
    ms: Date.now() - t0,
    detail: r.status === 0 ? "matches aura.html" : "stale — run node sync-standalone.js",
    output: ((r.stdout || "") + (r.stderr || "")).trim()
  }];
}

/* ---------- 4. the phone layout (skips cleanly when no browser is installed) ---------- */
function checkPhone() {
  const t0 = Date.now();
  const script = path.join(ROOT, 'tools', 'phone-check.js');
  if (!fs.existsSync(script)) return [{ name: 'layout · phone', ok: false, ms: 0, detail: 'missing tools/phone-check.js' }];
  const r = spawnSync(process.execPath, [script], { cwd: ROOT, encoding: 'utf8', timeout: 240000 });
  const out = ((r.stdout || '') + (r.stderr || '')).trim();
  const skipped = /^SKIPPED:/m.test(out);
  return [{
    name: 'layout · phone',
    ok: skipped || r.status === 0,
    ms: Date.now() - t0,
    detail: skipped ? out.split(/\r?\n/)[0].toLowerCase() : (r.status === 0 ? 'composer, thread and keyboard fit' : 'layout regressed'),
    output: out
  }];
}

/* ---------- 5. the study cards (skips cleanly when no browser is installed) ---------- */
function checkStudyCards() {
  const t0 = Date.now();
  const script = path.join(ROOT, 'tools', 'study-card-check.js');
  if (!fs.existsSync(script)) return [{ name: 'ui · study cards', ok: false, ms: 0, detail: 'missing tools/study-card-check.js' }];
  const r = spawnSync(process.execPath, [script], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  const out = ((r.stdout || '') + (r.stderr || '')).trim();
  const skipped = /^SKIPPED:/m.test(out);
  return [{
    name: 'ui · study cards',
    ok: skipped || r.status === 0,
    ms: Date.now() - t0,
    detail: skipped ? out.split(/\r?\n/)[0].toLowerCase() : (r.status === 0 ? 'poll, hint and result cards' : 'a study card regressed'),
    output: out
  }];
}

/* ---------- 6. report ---------- */
const t0 = Date.now();
const checks = checkSyntax().concat(checkSuites()).concat(checkStandalone()).concat(checkPhone()).concat(checkStudyCards());
const failed = checks.filter(c => !c.ok);

for (const c of checks) {
  if (c.ok) {
    if (!quiet) console.log("  ✓ " + c.name + "  " + c.ms + "ms" + (c.detail ? " — " + c.detail : ""));
  } else {
    console.log("  ✗ " + c.name + "  " + c.ms + "ms" + (c.detail ? " — " + c.detail : ""));
    const body = (c.output || "").split("\n").filter(Boolean);
    for (const line of body.slice(-12)) console.log("      " + line);
  }
}

const total = Date.now() - t0;
console.log(
  "\n" + (failed.length
    ? "FAILED " + failed.length + " of " + checks.length + " checks (" + total + "ms)"
    : "all " + checks.length + " checks passed (" + total + "ms)")
);
if (failed.length) {
  console.log("  red: " + failed.map(c => c.name).join(", "));
  process.exitCode = 1;
}

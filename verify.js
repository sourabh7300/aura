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
  { name: "data-lane", cwd: ROOT, file: "tools/data-lane-check.js" },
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
  { name: "backend · live", cwd: BACKEND, file: "live.test.js" },
  { name: "backend · bot-desk", cwd: BACKEND, file: "botdesk.test.js" },
  { name: "backend · security", cwd: BACKEND, file: "security.test.js" },
  { name: "backend · keyreport", cwd: BACKEND, file: "keyreport.test.js" },
  { name: "backend · versions", cwd: BACKEND, file: "versions.test.js" },
  { name: "backend · origins", cwd: BACKEND, file: "origins.test.js" },
  { name: "backend · identity", cwd: BACKEND, file: "identity.test.js" },
  { name: "backend · capabilities", cwd: BACKEND, file: "capabilities.test.js" },
  { name: "backend · roster", cwd: BACKEND, file: "roster.test.js" },
  { name: "backend · nim-models", cwd: BACKEND, file: "nim-models.test.js" },
  { name: "backend · scorecard", cwd: BACKEND, file: "scorecard.test.js" },
  { name: "backend · metrics", cwd: BACKEND, file: "metrics.test.js" },
  { name: "backend · benchmark", cwd: BACKEND, file: "benchmark.js" },
  { name: "backend · source-stamp", cwd: BACKEND, file: "source-stamp.test.js" },
  { name: "backend · debug", cwd: BACKEND, file: "debug.test.js" },
  { name: "backend · notes-summary", cwd: BACKEND, file: "notes-summary-route.test.js" },
  { name: "backend · demo-route", cwd: BACKEND, file: "demo-route.test.js" },
  { name: "backend · chat-deadline", cwd: BACKEND, file: "chat-deadline.test.js", env: { CHAT_DEADLINE_MS: "1500" } },
  { name: "backend · lessons-route", cwd: BACKEND, file: "lessons-route.test.js" },
  { name: "backend · lessons-persist", cwd: BACKEND, file: "lessons-persist.test.js" },
  { name: "backend · stream-route", cwd: BACKEND, file: "stream-route.test.js" },
  { name: "mobile app", cwd: ROOT, file: "mobile.test.js" }
];
const SUITE_TIMEOUT_MS = 300000;

function checkSuites() {
  const out = [];
  for (const s of SUITES) {
    const file = path.join(s.cwd, s.file);
    if (!fs.existsSync(file)) {
      out.push({ name: "suite · " + s.name, ok: false, ms: 0, detail: "missing " + s.file });
      continue;
    }
    const t0 = Date.now();
    /* a hung suite must fail the gate, not hang publish-all forever */
    const env = s.env ? Object.assign({}, process.env, s.env) : process.env;
    const r = spawnSync(process.execPath, [s.file], { cwd: s.cwd, encoding: "utf8", timeout: SUITE_TIMEOUT_MS, env });
    const item = {
      name: "suite · " + s.name,
      ok: r.status === 0,
      ms: Date.now() - t0,
      output: ((r.stdout || "") + (r.stderr || "")).trim()
    };
    if (r.error && r.error.code === "ETIMEDOUT") item.detail = "timed out after " + Math.round(SUITE_TIMEOUT_MS / 1000) + "s — killed";
    out.push(item);
  }
  return out;
}

/* ---------- 2b. root scripts and tools parse too ---------- */
function checkRootScripts() {
  const t0 = Date.now();
  const vm = require("vm");
  const bad = [];
  const files = [];
  try {
    for (const f of fs.readdirSync(ROOT)) if (/\.(js|cjs)$/.test(f)) files.push(f);
    for (const f of fs.readdirSync(path.join(ROOT, "tools"))) if (/\.js$/.test(f)) files.push(path.join("tools", f));
  } catch (e) { bad.push("cannot list scripts: " + String(e.message || e)); }
  for (const f of files) {
    let code = fs.readFileSync(path.join(ROOT, f), "utf8");
    if (/^#!/.test(code)) code = code.replace(/^#[^\n]*\n/, "");
    try { new vm.Script(code, { filename: f }); }
    catch (e) { bad.push(f + ": " + String((e && e.message) || e).split("\n")[0]); }
  }
  return [{
    name: "syntax · root scripts + tools",
    ok: bad.length === 0,
    ms: Date.now() - t0,
    detail: bad.length ? bad.slice(0, 3).join(" · ") : files.length + " scripts parse",
    output: bad.join("\n")
  }];
}

/* ---------- 2c. the phone bundle copies match mobile.html ---------- */
function checkMobileBuild() {
  const t0 = Date.now();
  const plain = s => s.replace(/\r\n/g, "\n");
  const read = f => (fs.existsSync(path.join(ROOT, f)) ? plain(fs.readFileSync(path.join(ROOT, f), "utf8")) : null);
  const bad = [];
  const pairs = [
    ["www/index.html", "mobile.html"],
    ["www/offline.html", "offline.html"],
    ["www/privacy-policy.html", "privacy-policy.html"],
    ["android/app/src/main/assets/public/index.html", "mobile.html"],
    ["android/app/src/main/assets/public/offline.html", "offline.html"],
    ["android/app/src/main/assets/public/privacy-policy.html", "privacy-policy.html"]
  ];
  if (fs.existsSync(path.join(ROOT, "ios", "App", "App", "public"))) {
    pairs.push(["ios/App/App/public/index.html", "mobile.html"]);
    pairs.push(["ios/App/App/public/offline.html", "offline.html"]);
    pairs.push(["ios/App/App/public/privacy-policy.html", "privacy-policy.html"]);
  }
  for (const [copy, orig] of pairs) {
    const want = read(orig);
    if (want == null) continue;
    const got = read(copy);
    if (got == null) { bad.push(copy + " is missing"); continue; }
    if (got !== want) bad.push(copy + " is stale");
  }
  return [{
    name: "build · mobile bundle matches mobile.html",
    ok: bad.length === 0,
    ms: Date.now() - t0,
    detail: bad.length ? (bad.slice(0, 3).join(" · ") + " — run node tools/build-mobile.js && npx cap sync android ios") : "www, android and ios copies are current",
    output: bad.join("\n")
  }];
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

/* ---------- 4b. the mobile app flow in a real browser (skips without Chrome) ---------- */
function checkMobileApp() {
  const t0 = Date.now();
  const script = path.join(ROOT, 'tools', 'mobile-check.js');
  if (!fs.existsSync(script)) return [{ name: 'ui · mobile app', ok: false, ms: 0, detail: 'missing tools/mobile-check.js' }];
  const r = spawnSync(process.execPath, [script], { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
  const out = ((r.stdout || '') + (r.stderr || '')).trim();
  const skipped = /^SKIPPED:/m.test(out);
  return [{
    name: 'ui · mobile app',
    ok: skipped || r.status === 0,
    ms: Date.now() - t0,
    detail: skipped ? out.split(/\r?\n/)[0].toLowerCase() : (r.status === 0 ? 'chat, table, photo history, offline retry, lock, export, delete' : 'the mobile app regressed'),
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
    detail: skipped ? out.split(/\r?\n/)[0].toLowerCase() : (r.status === 0 ? 'poll, hint, explain and result cards' : 'a study card regressed'),
    output: out
  }];
}

/* ---------- 5b. the spreadsheet lane in a real browser (skips cleanly when no browser is installed) ---------- */
function checkDataLaneUi() {
  const t0 = Date.now();
  const script = path.join(ROOT, 'tools', 'data-lane-ui-check.js');
  if (!fs.existsSync(script)) return [{ name: 'ui · data lane', ok: false, ms: 0, detail: 'missing tools/data-lane-ui-check.js' }];
  const r = spawnSync(process.execPath, [script], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  const out = ((r.stdout || '') + (r.stderr || '')).trim();
  const skipped = /^SKIPPED:/m.test(out);
  return [{
    name: 'ui · data lane',
    ok: skipped || r.status === 0,
    ms: Date.now() - t0,
    detail: skipped ? out.split(/\r?\n/)[0].toLowerCase() : (r.status === 0 ? 'card, viewer, filter and sort' : 'the spreadsheet card or viewer regressed'),
    output: out
  }];
}

/* ---------- 5c. the desktop shell: one chat search, shortcut list, About card (skips without Chrome) ---------- */
function checkUiShell() {
  const t0 = Date.now();
  const script = path.join(ROOT, 'tools', 'ui-shell-check.js');
  if (!fs.existsSync(script)) return [{ name: 'ui · shortcuts and about', ok: false, ms: 0, detail: 'missing tools/ui-shell-check.js' }];
  const r = spawnSync(process.execPath, [script], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  const out = ((r.stdout || '') + (r.stderr || '')).trim();
  const skipped = /^SKIPPED:/m.test(out);
  return [{
    name: 'ui · shortcuts and about',
    ok: skipped || r.status === 0,
    ms: Date.now() - t0,
    detail: skipped ? out.split(/\r?\n/)[0].toLowerCase() : (r.status === 0 ? 'chat search, shortcuts, about card, palette' : 'a shell control regressed'),
    output: out
  }];
}

/* ---------- 5d. the offline Workbench: tools that work with no AI (skips without Chrome) ---------- */
function checkWorkbench() {
  const t0 = Date.now();
  const script = path.join(ROOT, 'tools', 'workbench-check.js');
  if (!fs.existsSync(script)) return [{ name: 'ui · workbench (no AI)', ok: false, ms: 0, detail: 'missing tools/workbench-check.js' }];
  const r = spawnSync(process.execPath, [script], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  const out = ((r.stdout || '') + (r.stderr || '')).trim();
  const skipped = /^SKIPPED:/m.test(out);
  return [{
    name: 'ui · workbench (no AI)',
    ok: skipped || r.status === 0,
    ms: Date.now() - t0,
    detail: skipped ? out.split(/\r?\n/)[0].toLowerCase() : (r.status === 0 ? 'notes, tasks, flashcards, timer, calculator, converter, table' : 'an offline workbench tool regressed'),
    output: out
  }];
}

/* ---------- 5d-bis. the built-in Skills library: one-tap prompts and slash menu (skips without Chrome) ---------- */
function checkSkills() {
  const t0 = Date.now();
  const script = path.join(ROOT, 'tools', 'skills-check.js');
  if (!fs.existsSync(script)) return [{ name: 'ui \u00b7 built-in skills', ok: false, ms: 0, detail: 'missing tools/skills-check.js' }];
  const r = spawnSync(process.execPath, [script], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  const out = ((r.stdout || '') + (r.stderr || '')).trim();
  const skipped = /^SKIPPED:/m.test(out);
  return [{
    name: 'ui \u00b7 built-in skills',
    ok: skipped || r.status === 0,
    ms: Date.now() - t0,
    detail: skipped ? out.split(/\r?\n/)[0].toLowerCase() : (r.status === 0 ? 'skills tab, search, slash menu, one-tap prompt, offline' : 'the built-in skills library regressed'),
    output: out
  }];
}

/* ---------- 5e. the desktop agent: bridge PC actions, background jobs, voice parser ---------- */
function checkDesktopAgent() {
  const t0 = Date.now();
  const script = path.join(ROOT, 'tools', 'desktop-agent-check.js');
  if (!fs.existsSync(script)) return [{ name: 'desktop · voice and background jobs', ok: false, ms: 0, detail: 'missing tools/desktop-agent-check.js' }];
  const r = spawnSync(process.execPath, [script], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  const out = ((r.stdout || '') + (r.stderr || '')).trim();
  const skipped = /^SKIPPED:/m.test(out);
  return [{
    name: 'desktop · voice and background jobs',
    ok: skipped || r.status === 0,
    ms: Date.now() - t0,
    detail: skipped ? out.split(/\r?\n/)[0].toLowerCase() : (r.status === 0 ? 'bridge allowlist, job queue, voice command parser' : 'the desktop agent regressed'),
    output: out
  }];
}

/* ---------- 6. the PWA surface: manifest, service worker, offline page, privacy ---------- */
function checkPwa() {
  const t0 = Date.now();
  const bad = [];
  let man = null;
  try { man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8')); }
  catch (e) { bad.push('manifest.webmanifest is not JSON: ' + e.message); }
  if (man) {
    for (const k of ['name', 'short_name', 'description', 'start_url', 'scope', 'display', 'background_color', 'theme_color', 'icons']) {
      if (!man[k]) bad.push('manifest is missing ' + k);
    }
    if (man.display !== 'standalone') bad.push('display is not standalone');
    if (man.start_url !== './aura.html') bad.push('start_url is ' + man.start_url);
    const icons = man.icons || [];
    const want = [['192x192', 'any'], ['512x512', 'any'], ['192x192', 'maskable'], ['512x512', 'maskable']];
    for (const [size, purpose] of want) {
      if (!icons.some((i) => i.sizes === size && String(i.purpose || 'any') === purpose)) bad.push('no ' + purpose + ' ' + size + ' icon');
    }
    for (const i of icons) {
      const rel = String(i.src || '').replace(/^\.\//, '');
      if (rel && !rel.startsWith('data:') && !fs.existsSync(path.join(ROOT, rel))) bad.push('icon file missing: ' + rel);
    }
  }
  const swCheck = spawnSync(process.execPath, ['--check', path.join(ROOT, 'sw.js')], { encoding: 'utf8' });
  if (swCheck.status !== 0) bad.push('sw.js does not parse');
  const sw = fs.existsSync(path.join(ROOT, 'sw.js')) ? fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8') : '';
  if (!/isBackend/.test(sw) || !/NetworkOnly/i.test(sw)) bad.push('sw.js does not bypass the backend cache');
  if (!/offline\.html/.test(sw)) bad.push('sw.js does not fall back to offline.html');
  for (const f of ['offline.html', 'privacy-policy.html', 'aura.html', 'index.html', 'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'assets/brand/aura-mark.svg']) {
    if (!fs.existsSync(path.join(ROOT, f))) bad.push('missing ' + f);
  }
  for (const f of ['aura.html', 'index.html']) {
    const doc = fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f), 'utf8') : '';
    if (!/aura-mark\.svg/.test(doc)) bad.push(f + ' has no SVG logo link');
  }
  const aura = fs.existsSync(path.join(ROOT, 'aura.html')) ? fs.readFileSync(path.join(ROOT, 'aura.html'), 'utf8') : '';
  if (!/rel="manifest" href="\.\/manifest\.webmanifest"/.test(aura)) bad.push('aura.html does not link the manifest');
  if (!/privacy-policy\.html/.test(aura)) bad.push('aura.html has no privacy link');
  const index = fs.existsSync(path.join(ROOT, 'index.html')) ? fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8') : '';
  if (!/rel="manifest" href="manifest\.webmanifest"/.test(index)) bad.push('index.html does not link the manifest');
  if (!/privacy-policy\.html/.test(index)) bad.push('index.html has no privacy link');
  return [{
    name: 'pwa · manifest, sw, offline, privacy',
    ok: bad.length === 0,
    ms: Date.now() - t0,
    detail: bad.length ? bad.slice(0, 3).join(' · ') : 'manifest valid, sw parses, API uncached, both pages linked',
    output: bad.join('\n')
  }];
}

/* ---------- 6b. discovery: search and share tags ---------- */
function checkDiscovery() {
  const t0 = Date.now();
  const bad = [];
  const read = (f) => (fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f), "utf8") : "");
  const aura = read("aura.html");
  const index = read("index.html");
  for (const [name, html] of [["aura.html", aura], ["index.html", index]]) {
    const need = [
      ['name="description"', 'description'],
      ['rel="canonical"', 'canonical'],
      ['property="og:title"', 'og:title'],
      ['property="og:description"', 'og:description'],
      ['property="og:image"', 'og:image'],
      ['name="twitter:card"', 'twitter:card']
    ];
    for (const [needle, label] of need) if (!html.includes(needle)) bad.push(name + ' has no ' + label);
  }
  if (!/application\/ld\+json/.test(aura)) bad.push('aura.html has no JSON-LD block');
  if (!/og-image\.png/.test(aura)) bad.push('aura.html does not point at og-image.png');
  const og = path.join(ROOT, 'og-image.png');
  if (!fs.existsSync(og)) bad.push('og-image.png is missing');
  else {
    const buf = fs.readFileSync(og);
    if (buf.readUInt32BE(16) !== 1200 || buf.readUInt32BE(20) !== 630) bad.push('og-image.png is not 1200x630');
  }
  if (!fs.existsSync(path.join(ROOT, 'robots.txt'))) bad.push('robots.txt is missing');
  /* a Search Console owner file must carry exactly its own name, or Google rejects it */
  for (const f of fs.readdirSync(ROOT).filter((n) => /^google[A-Za-z0-9_-]+\.html$/.test(n))) {
    const text = fs.readFileSync(path.join(ROOT, f), 'utf8').trim();
    if (text !== 'google-site-verification: ' + f) bad.push(f + ' has the wrong verification text');
  }
  const map = read('sitemap.xml');
  if (!map) bad.push('sitemap.xml is missing');
  else if (!/aura\.html/.test(map)) bad.push('sitemap.xml does not list aura.html');
  return [{
    name: 'discovery · search and share tags',
    ok: bad.length === 0,
    ms: Date.now() - t0,
    detail: bad.length ? bad.slice(0, 3).join(' · ') : 'description, canonical, OG, JSON-LD, robots, sitemap',
    output: bad.join('\n')
  }];
}

/* ---------- 7. report ---------- */
const t0 = Date.now();
const checks = checkSyntax().concat(checkRootScripts()).concat(checkSuites()).concat(checkMobileBuild()).concat(checkStandalone()).concat(checkPhone()).concat(checkMobileApp()).concat(checkStudyCards()).concat(checkDataLaneUi()).concat(checkUiShell()).concat(checkWorkbench()).concat(checkSkills()).concat(checkDesktopAgent()).concat(checkPwa()).concat(checkDiscovery());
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

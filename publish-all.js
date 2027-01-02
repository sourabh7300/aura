#!/usr/bin/env node
/* ============================================================
   AURA publish-all.js — one command, three destinations.

     node publish-all.js                 build + Pages + backend + Firebase + Anna
     node publish-all.js --dry-run       show the plan, touch nothing
     node publish-all.js --no-anna       skip the Anna publish
     node publish-all.js --no-backend    skip the Render mirror
     node publish-all.js --no-firebase   skip the Firebase Hosting lane
     node publish-all.js --only-anna     Anna only (no git, no Pages)
     node publish-all.js --bump minor    Anna version bump kind (patch|minor|major)
     node publish-all.js --no-verify     skip the gate (emergency only — say why)

   WHY EVERY STEP EXISTS
   0. Verify     — verify.js syntax-checks every backend file and runs every suite
                   (root 7 + namecheck + backend 6). It runs BEFORE anything is
                   pushed: a red suite must never reach Pages, Render, Firebase or
                   Anna, because undoing a four-destination release is expensive.
   1. Pages      — the standalone site lives in THIS repo (sourabh7300/aura).
   2. Backend    — Render runs the backend from the PORTFOLIO repo
                   (sourabh7300.github.io), NOT from here. Skipping this mirror
                   silently leaves the live API on an old build; that is exactly
                   how anna.partners ended up with a 403 on every request.
   3. Firebase   — aura-live-81185.web.app is an advertised URL (portfolio README,
                   backend CORS allowlist). It used to be deployed by hand from a
                   different folder, so it silently fell behind every release.
                   firebase-deploy.js builds it from THIS aura.html and verifies
                   both live paths byte-for-byte.
   4. Anna       — the app is a static bundle (build-bundle.cjs) uploaded with the
                   anna-app CLI (>= 0.1.77). The retired working/bundle/init upload
                   returns HTTP 410; the new protocol stages the file_map with
                   POST /bundles, uploads missing bytes with POST /blobs, and binds
                   the bundle to the draft with PUT /working (bundle_digest) in one
                   commit. `release` only works once the app is APPROVED, so a
                   pending review is reported, never forced.
   ============================================================ */
const { execSync, spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");

const ROOT = __dirname;
const PORTFOLIO_REPO = process.env.PORTFOLIO_REPO || "https://github.com/sourabh7300/sourabh7300.github.io.git";
const PAGES_URLS = ["https://sourabh7300.github.io/aura/aura.html", "https://sourabh7300.github.io/aura.html"];
const BACKEND = process.env.AURA_BACKEND_URL || "https://aura-backend-jomj.onrender.com";
/* "null" is the sandboxed-iframe origin Anna uses for app windows — probing it here
   catches the exact failure that made the app look dead inside the dashboard. */
const CORS_PROBES = ["https://anna.partners", "https://preview.anna.partners", "https://sourabh7300.github.io", "null"];
const ANNA_SLUG = "aura-ai";
/* Files that stay on this machine and must never be committed or pushed:
   the outreach trackers (contacts + notes) and the MIIC prep notes. An untracked
   test stub (*.stub.js) that no tracked file refers to is also local-only: publish
   never adds it and it does not block a publish. A stub that tracked code DOES
   refer to still stops the publish, so a test can never ship without its stub. */
const LOCAL_ONLY = [
  "docs/aura-sponsor-outreach.md",
  "docs/aura-small-sponsors-20dec.md",
  "docs/aura-miic-demo-script.md",
  "docs/aura-miic-business-note.md",
  "docs/aura-demo-video-script.md",
  "docs/aura-iitm-one-pager.pdf",
  "docs/aura-outreach-tracker.csv",
  "docs/aura-outreach-email-template.txt",
  "docs/aura-outreach-daily-routine.md"
];
const isStub = f => /\.stub\.js$/i.test(f);
const trackedRefs = f => spawnSync("git", ["grep", "-q", "-F", "--", path.basename(f)], { cwd: ROOT }).status === 0;

const argv = process.argv.slice(2);
const has = f => argv.includes(f);
const val = (f, d) => { const i = argv.indexOf(f); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };

const DRY = has("--dry-run");
const ONLY_ANNA = has("--only-anna");
const DO_PAGES = !has("--no-pages") && !ONLY_ANNA;
const DO_BACKEND = !has("--no-backend") && !ONLY_ANNA;
const DO_FIREBASE = !has("--no-firebase") && !ONLY_ANNA;
const DO_ANNA = !has("--no-anna");
const DO_VERIFY = !has("--no-verify") && !ONLY_ANNA;
const BUMP = val("--bump", "patch");

const results = [];
function step(t) { console.log("\n== " + t + " =="); }
function ok(name, detail) { results.push({ name, ok: true, detail }); console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
function bad(name, detail) { results.push({ name, ok: false, detail }); console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
function sh(cmd, cwd) {
  if (DRY) { console.log("  [dry] " + cmd); return ""; }
  return execSync(cmd, { cwd: cwd || ROOT, stdio: "inherit", timeout: 600000 });
}
function cap(cmd, cwd) {
  try { return execSync(cmd, { cwd: cwd || ROOT, stdio: "pipe", encoding: "utf8", timeout: 60000 }); }
  catch (e) { return ((e.stdout || "") + (e.stderr || "")).trim(); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
/* `git diff --cached --quiet` exits 1 when something is staged — its stdout is empty
   either way, so the exit status is the only trustworthy signal. */
function staged(cwd) { return spawnSync("git", ["diff", "--cached", "--quiet"], { cwd, encoding: "utf8" }).status !== 0; }
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const plain = s => s.replace(/\r\n/g, "\n");
/* The old bundle/init protocol is gone (HTTP 410). @anna-ai/cli 0.1.77 is the first
   release that speaks POST /bundles + POST /blobs + PUT /working, so refuse an older
   CLI before it wastes a cut or leaves a half-pushed draft. */
const ANNA_CLI_MIN = "0.1.77";
function annaCliVersion() {
  const out = cap("anna-app --version", ROOT);
  const m = out.match(/(\d+)\.(\d+)\.(\d+)/);
  return m ? m[0] : "";
}
function verCmp(a, b) {
  const pa = a.split(".").map(n => parseInt(n, 10) || 0);
  const pb = b.split(".").map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0); }
  return 0;
}

async function fetchText(url, ms) {
  try {
    const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(ms || 15000) });
    return r.ok ? plain(await r.text()) : null;
  } catch (e) { return null; }
}

/* ---------- 0. verify gate: nothing ships from a red tree ---------- */
async function verify() {
  if (!DO_VERIFY) return true;
  step("0/6 · verify (backend syntax + every suite)");
  if (DRY) { console.log("  [dry] node verify.js"); ok("verify plan", "every suite + syntax, then publish"); return true; }
  if (!fs.existsSync(path.join(ROOT, "verify.js"))) { bad("verify gate", "verify.js missing"); return false; }
  const r = spawnSync(process.execPath, ["verify.js"], { cwd: ROOT, stdio: "inherit", timeout: 900000 });
  if (r.error && r.error.code === "ETIMEDOUT") {
    bad("verify gate", "verify did not finish in 15 min — killed; publish aborted");
    return false;
  }
  if (r.status !== 0) {
    bad("verify gate", "a check is red — publish aborted before any destination moved");
    return false;
  }
  ok("verify gate", "all checks green (pass --no-verify only if you know why)");
  return true;
}

/* ---------- 1. build both artifacts ---------- */
async function build() {
  step("1/6 · build (standalone copy + Anna bundle)");
  if (fs.existsSync(path.join(ROOT, "sync-standalone.js"))) {
    try { sh("node sync-standalone.js"); ok("standalone refreshed"); }
    catch (e) { bad("standalone build", String(e.message || e).slice(0, 120)); }
  }
  if (fs.existsSync(path.join(ROOT, "build-bundle.cjs"))) {
    try { sh("node build-bundle.cjs"); ok("anna bundle rebuilt"); }
    catch (e) { bad("anna bundle", String(e.message || e).slice(0, 160)); }
  }
}

/* ---------- 2. Pages: commit + push this repo, then verify bytes ---------- */
async function pages() {
  if (!DO_PAGES) return;
  step("2/6 · Pages (sourabh7300/aura)");
  const local = plain(fs.readFileSync(path.join(ROOT, "aura.html"), "utf8"));
  const want = sha(local);
  if (DRY) { console.log("  [dry] git add -u && commit && push  (build " + want.slice(0, 7) + ")"); return ok("Pages plan", "commit + push, then both URLs verified against build " + want.slice(0, 7)); }

  /* new install-app files are untracked until the first push, and `git add -u`
     ignores untracked paths */
  const fresh = ["manifest.webmanifest", "sw.js", "offline.html", "privacy-policy.html", "robots.txt", "sitemap.xml", "og-image.png", "icon-192.png", "icon-512.png"]
    .filter(f => fs.existsSync(path.join(ROOT, f)));
  if (fs.existsSync(path.join(ROOT, "assets", "icons"))) fresh.push("assets/icons");
  if (fs.existsSync(path.join(ROOT, "assets", "brand"))) fresh.push("assets/brand");
  if (fs.existsSync(path.join(ROOT, "assets", "og"))) fresh.push("assets/og");
  /* Search Console owner files are named by Google, so they are never in a fixed list */
  for (const f of fs.readdirSync(ROOT)) if (/^google[A-Za-z0-9_-]+\.html$/.test(f)) fresh.push(f);
  /* SAFETY: a new source file (for example a test stub the edited test needs) is
     untracked until someone adds it. `git add -u` skips it, so the push would carry
     a test that needs a file the remote does not have. Stop before staging. */
  const allowed = f => fresh.some(x => f === x || f.startsWith(x + "/")) ||
    LOCAL_ONLY.indexOf(f) >= 0 || (isStub(f) && !trackedRefs(f));
  const untracked = cap("git ls-files --others --exclude-standard", ROOT)
    .split(/\r?\n/).map(s => s.trim()).filter(Boolean).filter(f => !allowed(f));
  if (untracked.length) {
    bad("untracked files", "commit or ignore these first — git would not ship them: " + untracked.slice(0, 5).join(", ") + (untracked.length > 5 ? " (+" + (untracked.length - 5) + " more)" : ""));
    return false; /* tree is not ready: stop before any destination moves */
  }
  sh("git add -u", ROOT);
  /* `git add -u` stages every modified tracked file; take the tracked local-only
     docs back out so the outreach trackers never reach the commit */
  const keptTracked = cap("git ls-files -- " + LOCAL_ONLY.map(f => JSON.stringify(f)).join(" "), ROOT)
    .split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  for (const f of keptTracked) cap("git reset -q HEAD -- " + JSON.stringify(f), ROOT);
  /* A path in .gitignore (assets/og is build output) makes plain `git add` exit 1 and
     took the whole publish down with it. Skip what git will refuse instead. */
  const addable = fresh.filter(f => spawnSync("git", ["check-ignore", "-q", f], { cwd: ROOT }).status !== 0);
  if (addable.length) sh("git add " + addable.join(" "), ROOT);
  const skipped = fresh.filter(f => addable.indexOf(f) < 0);
  if (skipped.length) console.log("  · ignored by .gitignore, not shipped by git: " + skipped.join(", "));
  let committed = false;
  if (staged(ROOT)) {
    const msg = "AURA update " + new Date().toISOString().slice(0, 16).replace("T", " ") + " [build " + want.slice(0, 7) + "]";
    sh('git commit -m "' + msg + '"', ROOT);
    committed = true;
  }
  /* A push that is rejected (the daily audit commits on its own schedule) used to be
     swallowed here, so the summary claimed "pushed" while GitHub still had the old
     head. Rebase once and retry; report a real failure instead of a false success.
     --autostash lets the rebase run while local-only docs stay modified. */
  let pushed = false;
  for (let attempt = 1; attempt <= 2 && !pushed; attempt++) {
    try { sh("git push origin HEAD:main", ROOT); pushed = true; }
    catch (e) {
      try { sh("git pull --rebase --autostash origin main", ROOT); }
      catch (e2) {
        /* never leave the repo stuck in a half-finished rebase */
        try { sh("git rebase --abort", ROOT); } catch (e3) { }
        break;
      }
    }
  }
  if (pushed) ok(committed ? "pushed" : "nothing to commit", "build " + want.slice(0, 7));
  else {
    bad("git push", "rejected by the remote and the rebase retry failed — run git pull --rebase && git push");
    return false; /* nothing was pushed: do not deploy the other destinations alone */
  }

  for (let i = 1; i <= 8; i++) {
    let all = true;
    for (const u of PAGES_URLS) {
      const live = await fetchText(u + "?v=" + Date.now());
      if (!live || sha(live) !== want) { all = false; break; }
    }
    if (all) return ok("live pages match", "both URLs byte-identical (" + ((i - 1) * 20) + "s)");
    if (i < 8) await sleep(20000);
  }
  bad("live pages", "still serving an older build after ~3 min — Pages build may be queued");
}

/* ---------- 3. backend mirror into the portfolio repo Render runs ---------- */
async function backend() {
  if (!DO_BACKEND) return;
  if (DRY) { step("3/6 · backend mirror"); console.log("  [dry] clone portfolio repo, copy aura-backend/*.js|json, push, then verify Render restart + CORS for " + CORS_PROBES.length + " origins"); return ok("backend plan", "mirror to portfolio repo, wait for Render restart, probe " + CORS_PROBES.length + " origins"); }
  step("3/6 · backend mirror → portfolio repo (this is what Render runs)");
  const before = await fetchText(BACKEND + "/health");
  const startedBefore = (() => { try { return JSON.parse(before).started; } catch (e) { return null; } })();

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aura-pf-"));
  let mirrored = false, mirrorFailed = false;
  try {
    sh("git clone --depth 1 " + PORTFOLIO_REPO + " " + JSON.stringify(tmp), ROOT);
    const src = path.join(ROOT, "aura-backend");
    const dst = path.join(tmp, "aura-backend");
    fs.mkdirSync(dst, { recursive: true });
    const stampMod = require(path.join(src, "source-stamp.js"));
    let copied = 0;
    for (const f of fs.readdirSync(src)) {
      if (!stampMod.isSource(f)) continue;
      fs.copyFileSync(path.join(src, f), path.join(dst, f));
      copied++;
    }
    /* runtime state (study-memory.json) is never source: drop a copy an older mirror
       pushed into the portfolio repo and stage the removal */
    for (const f of stampMod.RUNTIME_ONLY) {
      const stray = path.join(dst, f);
      if (fs.existsSync(stray)) {
        fs.unlinkSync(stray);
        console.log("  · removed runtime file from the public mirror: " + f);
      }
    }
    /* Render installs the ROOT package.json (its start command is `node server.js` at
       the repo root, which forwards into aura-backend/). A dependency added only in
       aura-backend/package.json is therefore invisible to the deployed process — that
       is exactly how web-push went missing while the code and the env vars were live.
       Keep the two dependency lists in step on every mirror. */
    try {
      const depSrc = JSON.parse(fs.readFileSync(path.join(src, "package.json"), "utf8"));
      const rootPkgPath = path.join(tmp, "package.json");
      const rootPkg = fs.existsSync(rootPkgPath)
        ? JSON.parse(fs.readFileSync(rootPkgPath, "utf8"))
        : { name: "sourabh-portfolio-root", private: true, engines: { node: ">=18" }, scripts: { start: "node aura-backend/server.js" }, dependencies: {} };
      rootPkg.dependencies = rootPkg.dependencies || {};
      const added = [];
      for (const [name, ver] of Object.entries(depSrc.dependencies || {})) {
        if (rootPkg.dependencies[name] !== ver) { rootPkg.dependencies[name] = ver; added.push(name); }
      }
      if (added.length) {
        fs.writeFileSync(rootPkgPath, JSON.stringify(rootPkg, null, 2) + "\n");
        sh("git add package.json", tmp);
        ok("root package.json synced", "added/updated: " + added.join(", "));
      }
    } catch (e) {
      bad("root package.json sync", String(e.message || e).slice(0, 160));
    }
    sh("git add aura-backend", tmp);
    const changed = staged(tmp);
    if (changed) {
      sh('git commit -m "AURA backend mirror [build ' + sha(plain(fs.readFileSync(path.join(ROOT, "aura.html"), "utf8"))).slice(0, 7) + ']"', tmp);
      /* the portfolio repo gets other commits too (daily audit), so retry a rejected
         push after one rebase instead of failing the mirror */
      let pushed = false;
      for (let attempt = 1; attempt <= 2 && !pushed; attempt++) {
        try { sh("git push origin HEAD:main", tmp); pushed = true; }
        catch (e) {
          try { sh("git pull --rebase origin main", tmp); }
          catch (e2) {
            try { sh("git rebase --abort", tmp); } catch (e3) { }
            break;
          }
        }
      }
      if (!pushed) throw new Error("mirror push rejected after rebase retry");
      mirrored = true;
      ok("mirrored " + copied + " backend files", "Render will redeploy");
    } else {
      ok("backend already in sync", copied + " files identical");
    }
  } catch (e) {
    mirrorFailed = true;
    bad("backend mirror", String(e.message || e).slice(0, 160));
  } finally {
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { }
  }

  /* THE STAMP IS THE SIGNAL (10 Dec 2026): a restart is not proof that Render built
     the new commit. The first version of this check waited only for `started` to
     change, read the old process and reported drift while the deploy was still
     queued. Poll for the stamp itself, and report it only once. */
  /* a failed mirror pushed nothing, so no live claim is possible — skip the poll */
  if (!mirrorFailed) {
    let restarted = !mirrored, live = "", liveStarted = "";
    try {
      const want = require(path.join(ROOT, "aura-backend", "source-stamp.js")).stamp();
      for (let i = 1; i <= (mirrored ? 15 : 1); i++) {
        if (mirrored) await sleep(20000);
        let j = {};
        /* one slow or empty /health answer must not end the whole poll loop */
        try { j = JSON.parse((await fetchText(BACKEND + "/health")) || "{}") || {}; } catch (e) { continue; }
        if (j.started && startedBefore && j.started !== startedBefore) { restarted = true; liveStarted = j.started; }
        live = j.srcBuild || "";
        if (live === want) break;
      }
      if (!mirrored) ok("backend unchanged", "no redeploy needed");
      else if (live === want) {
        ok("backend restarted", restarted ? (liveStarted || "new process") : "new stamp without a visible restart");
        ok("live build matches repo", want);
      }
      else bad("live build", "repo " + want + " · live " + (live || "no stamp — the host runs an older build") + " · Render had ~5 min");
    } catch (e) {
      bad("live build check", String((e && e.message) || e).slice(0, 160));
    }
  }

  /* the actual promise: every own origin gets a CORS preflight */
  for (const origin of CORS_PROBES) {
    let passed = false;
    for (let i = 1; i <= 6; i++) {
      try {
        const r = await fetch(BACKEND + "/v1/chat/completions", {
          method: "OPTIONS",
          headers: { Origin: origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type" },
          signal: AbortSignal.timeout(10000)
        });
        if ((r.status === 204 || r.status === 200) && (r.headers.get("access-control-allow-origin") || "") === origin) { passed = true; break; }
      } catch (e) { }
      if (i < 6) await sleep(10000);
    }
    passed ? ok("CORS " + origin) : bad("CORS " + origin, "preflight still blocked");
  }
}

/* ---------- 4. Firebase Hosting (aura-live-81185.web.app) ---------- */
async function firebase() {
  if (!DO_FIREBASE) return;
  if (DRY) {
    step("4/6 · Firebase Hosting (aura-live-81185.web.app)");
    try { sh("node firebase-deploy.js --dry-run"); } catch (e) { /* dry-run never deploys */ }
    return ok("firebase plan", "build firebase-public/ from aura.html, deploy to project aura-live-81185, verify / and /aura.html byte-exact");
  }
  step("4/6 · Firebase Hosting (aura-live-81185.web.app)");
  if (!fs.existsSync(path.join(ROOT, "firebase-deploy.js"))) return bad("firebase", "firebase-deploy.js missing");
  try {
    sh("node firebase-deploy.js");
    ok("firebase deployed", "root + /aura.html match this build");
  } catch (e) {
    bad("firebase deploy", String(e.message || e).slice(0, 200));
  }
}

/* ---------- 5. Anna publish ---------- */
async function anna() {
  if (!DO_ANNA) return;
  if (DRY) {
    step("5/6 · Anna app (bundle/blob upload protocol)");
    const av = annaCliVersion();
    if (!av) return bad("anna plan", "anna-app CLI not found — install @anna-ai/cli@" + ANNA_CLI_MIN);
    if (verCmp(av, ANNA_CLI_MIN) < 0) return bad("anna plan", "anna-app v" + av + " still uses the retired upload protocol (HTTP 410) — needs >= " + ANNA_CLI_MIN);
    ok("anna cli", "v" + av + " — POST /bundles + POST /blobs + PUT /working");
    console.log("  [dry] POST /api/v1/developer/apps/<app_id>/bundles (stage file_map, get digest + missing sha256)");
    console.log("  [dry] POST /api/v1/developer/apps/<app_id>/blobs (multipart missing blobs) -> PUT /working (manifest + bundle_digest)");
    console.log("  [dry] anna-app apps cut <next " + BUMP + " version> && anna-app apps submit-review " + ANNA_SLUG);
    return ok("anna plan", "bundle/blob upload via anna-app v" + av + ", then cut " + BUMP + " and submit-review; release only if APPROVED");
  }
  step("5/6 · Anna app (bundle/blob push, " + BUMP + " bump)");
  if (!fs.existsSync(path.join(ROOT, "manifest.json"))) return bad("anna publish", "manifest.json missing");
  const av = annaCliVersion();
  if (!av) return bad("anna cli", "anna-app not found — run npm i -g @anna-ai/cli@" + ANNA_CLI_MIN);
  if (verCmp(av, ANNA_CLI_MIN) < 0) return bad("anna cli", "v" + av + " sends the retired bundle/init upload (HTTP 410) — run npm i -g @anna-ai/cli@" + ANNA_CLI_MIN);

  /* NO VERSION SPAM — while a review is open, cutting another version every publish
     only stacks pending versions (89 of them at one point) and nothing can go live
     anyway. Skip the cut unless the owner asks for it with --force-anna. */
  try{
    const pre = cap("anna-app apps status " + ANNA_SLUG, ROOT);
    const pending = /status\s*:\s*pending_review/i.test(pre);
    const inReview = (pre.match(/in review\s*:\s*(v?[0-9][0-9.]*)/i) || [])[1] || "";
    if(pending && !has("--force-anna")){
      ok("anna skipped", (inReview ? inReview + " " : "") + "already pending_review — pass --force-anna to cut another");
      return;
    }
  }catch(e){}

  /* shell:true so the Windows .cmd shim resolves — spawnSync alone reports ENOENT there */
  /* NO LOCAL VERSION. Schema 4 rejects a top-level "version" (anna-app validate:
     "must NOT have additional properties"), so the manifest never carries one and the
     CLI alone owns version order: it bumps from the server's latest cut on publish. */

  /* The manifest cannot carry a version (schema 4: additionalProperties false), so the
     CLI's own `--bump` has nothing to count from and proposes 0.1.1 forever — a version
     that was cut long ago, which is why a publish failed with "version 0.1.1 already
     cut". Resolve the next version from the SERVER's latest cut and cut it explicitly. */
  const stNow = cap("anna-app apps status " + ANNA_SLUG, ROOT);
  const latest = (stNow.match(/latest\s*:\s*v?([0-9][0-9.]*)/) || [])[1] || "0.1.0";
  const nextVersion = (() => {
    const p = latest.split(".").map(n => parseInt(n, 10) || 0);
    while (p.length < 3) p.push(0);
    if (BUMP === "major") { p[0] += 1; p[1] = 0; p[2] = 0; }
    else if (BUMP === "minor") { p[1] += 1; p[2] = 0; }
    else p[2] += 1;
    return p.join(".");
  })();

  const push = spawnSync("anna-app apps push", { cwd: ROOT, encoding: "utf8", shell: true });
  const pushOut = ((push.stdout || "") + (push.stderr || "")).trim();
  if (push.status !== 0) {
    const last = (pushOut.split("\n").filter(Boolean).pop() || "push failed");
    const hint = /410|retired|upload protocol/i.test(pushOut) ? " (bundle/blob protocol needs anna-app >= " + ANNA_CLI_MIN + ")" : "";
    return bad("anna push", (last + hint).slice(0, 220));
  }
  const stagedLine = (pushOut.match(/UI bundle:\s*([^\n]+)/) || [])[1];
  if (stagedLine) ok("anna bundle staged", stagedLine.trim().slice(0, 160));

  const cutRes = spawnSync("anna-app apps cut " + nextVersion, { cwd: ROOT, encoding: "utf8", shell: true });
  const cutOut = ((cutRes.stdout || "") + (cutRes.stderr || "")).trim();
  const cut = cutOut.match(/cut immutable version ([\w.\-]+)/);
  if (!cut) {
    /* a cut can legitimately fail while another review is open — say why, do not guess */
    return bad("anna cut", (cutOut.split("\n").filter(Boolean).pop() || "no version cut").slice(0, 160));
  }
  const version = cut[1];
  ok("anna version cut", "v" + version + " (server latest was v" + latest + ")");

  const sub = spawnSync("anna-app apps submit-review " + ANNA_SLUG, { cwd: ROOT, encoding: "utf8", shell: true });
  const subOut = ((sub.stdout || "") + (sub.stderr || "")).trim();
  /submitted for review/i.test(subOut)
    ? ok("submitted for review", "v" + version)
    : bad("submit review", (subOut.split("\n").filter(Boolean).pop() || "").slice(0, 160));

  const statusOut = cap("anna-app apps status " + ANNA_SLUG, ROOT);
  const state = (statusOut.match(/status\s*:\s*(\w+)/) || [])[1] || "unknown";
  console.log("  · app status: " + state);

  if (state === "approved" || state === "published") {
    const rel = spawnSync("anna-app apps release " + version, { cwd: ROOT, encoding: "utf8", shell: true });
    const relOut = ((rel.stdout || "") + (rel.stderr || "")).trim();
    /released|live/i.test(relOut) ? ok("released live", "v" + version) : bad("release", relOut.split("\n").filter(Boolean).pop() || "");
  } else {
    console.log("  · v" + version + " waits on Anna admin approval — release is blocked while status is " + state);
  }
}

/* ---------- 5. summary ---------- */
function summary() {
  step("6/6 · summary");
  for (const r of results) console.log("  " + (r.ok ? "✓" : "✗") + " " + r.name + (r.detail ? " — " + r.detail : ""));
  const failed = results.filter(r => !r.ok);
  if (failed.length) { console.log("\n" + failed.length + " step(s) need attention."); process.exitCode = 1; }
  else console.log("\nAll destinations updated.");
}

(async () => {
  console.log("AURA publish-all" + (DRY ? " (dry run)" : "") + " — " + new Date().toISOString().slice(0, 16).replace("T", " "));
  if (!(await verify())) return summary();
  await build();
  if (await pages() === false) return summary();
  await backend();
  await firebase();
  await anna();
  summary();
})();

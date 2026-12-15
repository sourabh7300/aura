#!/usr/bin/env node
/* ============================================================
   AURA firebase-deploy.js — the Firebase Hosting lane.

     node firebase-deploy.js             build firebase-public + deploy + verify
     node firebase-deploy.js --dry-run   build the folder, deploy nothing
     node firebase-deploy.js --verify    only check what is live right now

   WHY THIS EXISTS
   aura-live-81185.web.app is a real advertised URL (portfolio README, backend
   CORS allowlist, MyPortfolio/firebase-projects.md). It used to be written by a
   separate, manual deploy from the portfolio folder, so it silently fell behind
   every time AURA shipped — that is the "why is it not updated" bug.

   This script builds the hosting folder from the SAME aura.html that Pages gets,
   deploys it to the project's root, and then byte-verifies the live root and
   /aura.html against that build. publish-all.js calls it on every publish, so
   all three public origins move together.
   ============================================================ */
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = __dirname;
const OUT = path.join(ROOT, "firebase-public");
const PROJECT = "aura-live-81185";
const URLS = ["https://aura-live-81185.web.app/", "https://aura-live-81185.web.app/aura.html"];

/* the shell assets aura.html asks for by relative path — a missing one is a 404 offline */
const ASSETS = ["sw.js", "manifest.webmanifest", "offline.html", "privacy-policy.html", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "og-image.png"];

const sha = (buf) => crypto.createHash("sha256").update(Buffer.from(String(buf).replace(/\r\n/g, "\n"), "utf8")).digest("hex");
const plain = (buf) => String(buf).replace(/\r\n/g, "\n");

function buildOut() {
  const src = fs.readFileSync(path.join(ROOT, "aura.html"));
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  /* root serves the app; /aura.html is kept byte-identical because that is the
     path quoted in older links and in the backend CORS list */
  fs.writeFileSync(path.join(OUT, "index.html"), src);
  fs.writeFileSync(path.join(OUT, "aura.html"), src);
  /* the integrations page is its own document next to the app */
  const integ = path.join(ROOT, "integrations.html");
  if (fs.existsSync(integ)) fs.copyFileSync(integ, path.join(OUT, "integrations.html"));
  /* the sponsor proof page: static, reads the public endpoints in the browser */
  const proof = path.join(ROOT, "proof.html");
  if (fs.existsSync(proof)) fs.copyFileSync(proof, path.join(OUT, "proof.html"));
  const copied = [];
  for (const f of ASSETS) {
    const p = path.join(ROOT, f);
    if (fs.existsSync(p)) { fs.copyFileSync(p, path.join(OUT, f)); copied.push(f); }
  }
  /* the manifest points at assets/icons, so the folder ships with the pages */
  const iconsSrc = path.join(ROOT, "assets", "icons");
  if (fs.existsSync(iconsSrc)) {
    fs.mkdirSync(path.join(OUT, "assets", "icons"), { recursive: true });
    for (const f of fs.readdirSync(iconsSrc)) { fs.copyFileSync(path.join(iconsSrc, f), path.join(OUT, "assets", "icons", f)); copied.push("assets/icons/" + f); }
  }
  const brandSrc = path.join(ROOT, "assets", "brand");
  if (fs.existsSync(brandSrc)) {
    fs.mkdirSync(path.join(OUT, "assets", "brand"), { recursive: true });
    for (const f of fs.readdirSync(brandSrc)) { fs.copyFileSync(path.join(brandSrc, f), path.join(OUT, "assets", "brand", f)); copied.push("assets/brand/" + f); }
  }
  return { src, copied };
}

async function verify(want) {
  let allOk = true;
  for (const u of URLS) {
    let ok = false;
    for (let i = 1; i <= 8; i++) {
      try {
        const r = await fetch(u + "?v=" + Date.now(), { cache: "no-store" });
        if (r.ok && sha(await r.text()) === want) { ok = true; console.log("  ✓ live " + u + " (attempt " + i + ")"); break; }
        if (r.ok) console.log("  · " + u + " serving another build (attempt " + i + "/8)");
      } catch (e) { console.log("  · " + u + " unreachable: " + (e.message || e)); }
      await new Promise((r) => setTimeout(r, 8000));
    }
    if (!ok) { allOk = false; console.log("  ✗ live " + u + " does not match this build"); }
  }
  return allOk;
}

/* the proof page is a separate document, so it is checked by its own marker: a 200
   that serves the app would pass a size check and still be the wrong page */
async function verifyProof() {
  const u = "https://aura-live-81185.web.app/proof.html";
  for (let i = 1; i <= 6; i++) {
    try {
      const r = await fetch(u + "?v=" + Date.now(), { cache: "no-store" });
      const t = r.ok ? await r.text() : "";
      if (/id="aura-proof"/.test(t) && /v1\/scorecard/.test(t)) { console.log("  \u2713 live " + u); return true; }
      console.log("  \u00b7 " + u + " not the proof page yet (attempt " + i + "/6)");
    } catch (e) { console.log("  \u00b7 " + u + " unreachable: " + (e.message || e)); }
    await new Promise((r) => setTimeout(r, 8000));
  }
  console.log("  \u2717 " + u + " did not serve the proof page");
  return false;
}

(async () => {
  const argv = process.argv.slice(2);
  const DRY = argv.includes("--dry-run");
  const ONLY_VERIFY = argv.includes("--verify");
  const local = fs.readFileSync(path.join(ROOT, "aura.html"));
  const want = sha(local);
  console.log("AURA firebase · project " + PROJECT + " · build " + want.slice(0, 12) + " · " + Math.round(local.length / 1024) + " KB");

  if (!ONLY_VERIFY) {
    const { copied } = buildOut();
    console.log("  built firebase-public/ (index.html + aura.html" + (copied.length ? " + " + copied.join(", ") : "") + ")");
    if (DRY) { console.log("  [dry] npx firebase-tools deploy --only hosting --project " + PROJECT); return; }
    const dep = spawnSync(
      "npx",
      ["--prefer-offline", "firebase-tools", "deploy", "--only", "hosting", "--project", PROJECT, "--non-interactive"],
      { cwd: ROOT, stdio: "inherit", shell: true }
    );
    if (dep.status !== 0) { console.error("  ✗ firebase deploy failed (exit " + dep.status + ")"); process.exit(1); }
    console.log("  ✓ deployed");
  }

  const ok = await verify(want);
  const proofOk = await verifyProof();
  if (!ok || !proofOk) process.exit(1);
  console.log("  ✓ firebase hosting is serving this build");
})().catch((e) => { console.error("firebase-deploy failed:", e.message); process.exit(1); });

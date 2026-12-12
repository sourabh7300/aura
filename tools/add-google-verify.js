#!/usr/bin/env node
/* ============================================================
   AURA tools/add-google-verify.js — publish a Search Console owner file.

     node tools/add-google-verify.js                (copies the file already in the root)
     node tools/add-google-verify.js <token>        (token from Search Console)
     node tools/add-google-verify.js google<token>.html

   Search Console → URL prefix property https://sourabh7300.github.io/
   → HTML file → it shows a file like "google1a2b3c4d.html" and the text
   "google-site-verification: google1a2b3c4d.html". Google writes that pair, so the
   token must come from Google: this tool never invents one.

   It then publishes the file to the site repo (sourabh7300.github.io) in the root
   and checks the live URL. The AURA repo gets the file too, so a fresh clone keeps it.
   ============================================================ */
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const SITE_REPO = process.env.PORTFOLIO_REPO || "https://github.com/sourabh7300/sourabh7300.github.io.git";
const LIVE = "https://sourabh7300.github.io";
const DRY = process.argv.includes("--dry-run");

const sh = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });

function argToken() {
  const raw = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!raw) return "";
  const m = raw.match(/google([A-Za-z0-9_-]+)\.html$/);
  return m ? m[1] : raw.trim();
}

function existingFile() {
  return fs.readdirSync(ROOT).find((f) => /^google[A-Za-z0-9_-]+\.html$/.test(f)) || "";
}

/* every Google owner file in the root, so a second property still works */
function ownerFiles() {
  return fs.readdirSync(ROOT).filter((f) => /^google[A-Za-z0-9_-]+\.html$/.test(f));
}

const token = argToken();
const name = token ? "google" + token + ".html" : existingFile();
if (!name) {
  console.log("No owner file yet. Run:");
  console.log("  node tools/add-google-verify.js <token from Search Console>");
  console.log("Or drop the file Google gives you into this folder and run it again.");
  process.exit(1);
}
if (!/^google[A-Za-z0-9_-]+\.html$/.test(name)) {
  console.log("That name is not a Search Console owner file: " + name);
  process.exit(1);
}

const body = "google-site-verification: " + name + "\n";
const target = path.join(ROOT, name);
fs.writeFileSync(target, body);
console.log("wrote " + name + " — " + body.trim());

if (DRY) {
  console.log("[dry-run] would commit and publish " + name + " to " + LIVE + "/" + name);
  process.exit(0);
}

/* 1. keep it in the AURA repo */
try {
  sh("git", ["add", name], ROOT);
  if (sh("git", ["diff", "--cached", "--name-only"], ROOT).trim()) {
    sh("git", ["commit", "-q", "-m", "Add the Search Console owner file\n\nSearch Console checks this exact name and text before it accepts sitemap.xml.\n\n🤖 Generated with Codebuff\nCo-Authored-By: Codebuff <noreply@codebuff.com>"], ROOT);
    sh("git", ["push", "-q", "origin", "main"], ROOT);
    console.log("pushed to the AURA repo");
  } else {
    console.log("AURA repo already has " + name);
  }
} catch (e) {
  console.log("could not commit to the AURA repo (continuing): " + e.message.split("\n")[0]);
}

/* 2. publish it at the site root, where Google looks */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aura-gsc-"));
try {
  sh("git", ["clone", "--depth", "1", SITE_REPO, tmp], ROOT);
  for (const f of ownerFiles()) {
    fs.copyFileSync(path.join(ROOT, f), path.join(tmp, f));
    sh("git", ["add", f], tmp);
  }
  if (sh("git", ["diff", "--cached", "--name-only"], tmp).trim()) {
    sh("git", ["-c", "user.name=AURA mirror", "-c", "user.email=aashoksingh577@gmail.com",
      "commit", "-q", "-m", "Publish the Search Console owner file"], tmp);
    sh("git", ["push", "-q", "origin", "HEAD:main"], tmp);
    console.log("published to the site repo");
  } else {
    console.log("site repo already serves " + name);
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

/* 3. prove it, with a cache-buster: Pages takes about a minute */
const url = LIVE + "/" + name + "?cb=" + Date.now();
for (let i = 1; i <= 12; i++) {
  let text = "", code = 0;
  try {
    const res = execFileSync("curl", ["-sS", "-w", "\n%{http_code}", "--max-time", "30", url], { encoding: "utf8" });
    const cut = res.lastIndexOf("\n");
    text = res.slice(0, cut).trim();
    code = Number(res.slice(cut + 1));
  } catch (e) {}
  if (code === 200 && text === body.trim()) {
    console.log("✓ " + LIVE + "/" + name + " returns 200 with the right text");
    process.exit(0);
  }
  console.log("[" + i + "] waiting: HTTP " + code + (text ? " — " + text.slice(0, 60) : ""));
  execFileSync("sleep", ["10"]);
}
console.log("✗ the live URL did not match yet. Pages can take a few minutes; run this again to re-check.");
process.exit(1);

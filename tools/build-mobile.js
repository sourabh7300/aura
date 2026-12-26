#!/usr/bin/env node
/* ============================================================
   AURA tools/build-mobile.js — build the folder Capacitor ships.

     node tools/build-mobile.js

   Copies only the files the installed app needs from the repo root into www/.
   The mobile app is mobile.html (a clean, phone-first chat app) and becomes
   index.html. The desktop app (aura.html), its heavy workbench/desktop panels,
   node_modules, android and the backend never enter the app bundle.

   Run this, then `npx cap sync android` (or `npm run cap:open`).
   ============================================================ */
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "www");

const FILES = [
  ["mobile.html", "index.html"],
  ["offline.html", "offline.html"],
  ["privacy-policy.html", "privacy-policy.html"],
  ["manifest.webmanifest", "manifest.webmanifest"],
  ["icon-192.png", "icon-192.png"],
  ["icon-512.png", "icon-512.png"],
  ["apple-touch-icon.png", "apple-touch-icon.png"]
];

const SKIP = /node_modules|[\\/]android[\\/]|\.git|aura-backend|^www[\\/]/;

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) {
    const src = path.join(from, name);
    const rel = path.relative(ROOT, src);
    if (SKIP.test(rel)) continue;
    const dst = path.join(to, name);
    const stat = fs.statSync(src);
    if (stat.isDirectory()) copyDir(src, dst);
    else fs.copyFileSync(src, dst);
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const copied = [];
for (const [from, to] of FILES) {
  const src = path.join(ROOT, from);
  if (!fs.existsSync(src)) { console.log("missing " + from + " — skipped"); continue; }
  fs.copyFileSync(src, path.join(OUT, to));
  copied.push(to);
}

/* the manifest and the service worker both point at ./assets/icons */
const icons = path.join(ROOT, "assets", "icons");
if (fs.existsSync(icons)) {
  copyDir(icons, path.join(OUT, "assets", "icons"));
  copied.push("assets/icons/ (" + fs.readdirSync(icons).length + " files)");
} else {
  console.log("missing assets/icons — run `node tools/make-icons.js` first");
}

console.log("www/ ready for Capacitor: " + copied.join(", "));

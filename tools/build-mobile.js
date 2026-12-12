#!/usr/bin/env node
/* ============================================================
   AURA tools/build-mobile.js — build the folder Capacitor ships.

     node tools/build-mobile.js

   Copies only the files the installed app needs from the repo root into www/:
   the app itself (aura.html becomes index.html), the service worker, the PWA
   manifest, the icons and the two public pages. node_modules, android and the
   backend never enter the app bundle.

   Run this, then `npx cap sync android` (or `npm run cap:open`).
   ============================================================ */
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "www");

const FILES = [
  ["aura.html", "index.html"],
  ["aura.html", "aura.html"],
  ["offline.html", "offline.html"],
  ["privacy-policy.html", "privacy-policy.html"],
  ["sw.js", "sw.js"],
  ["manifest.webmanifest", "manifest.webmanifest"],
  ["icon-192.png", "icon-192.png"],
  ["icon-512.png", "icon-512.png"],
  ["apple-touch-icon.png", "apple-touch-icon.png"],
  ["og-image.png", "og-image.png"]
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

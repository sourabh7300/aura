#!/usr/bin/env node
/* ============================================================
   AURA tools/make-icons.js — the app icon set, drawn from the vector logo.

     node tools/make-icons.js

   Master: assets/brand/aura-mark.svg (the eight-spoke aura burst inside an
   orbit ring, cyan to violet on midnight). The mark sits inside the maskable
   40% safe zone, so the same drawing works for "any" and "maskable".

   Writes:
     icon-512.png, icon-192.png, apple-touch-icon.png (root, 180px)
     assets/icons/icon-192.png, icon-512.png
     assets/icons/maskable-192.png, maskable-512.png

   Rasterised by the installed Chrome on a canvas, so the pixels stay crisp
   and no image library is needed. With no Chrome it prints SKIPPED and leaves
   the existing files alone.
   ============================================================ */
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "assets", "icons");
const SVG = path.join(ROOT, "assets", "brand", "aura-mark.svg");
const BG = "#05050A";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROMES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium"
].filter(Boolean);

async function connect(port) {
  let wsUrl = "";
  for (let i = 0; i < 60 && !wsUrl; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
      const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) wsUrl = page.webSocketDebuggerUrl;
    } catch (e) { /* still starting */ }
    if (!wsUrl) await sleep(250);
  }
  if (!wsUrl) throw new Error("no CDP page");
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const n = ++id;
    pending.set(n, { res, rej });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  const evalJs = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300));
    return r.result.value;
  };
  return { ws, send, evalJs };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  if (!fs.existsSync(SVG)) { console.log("SKIPPED: assets/brand/aura-mark.svg missing"); process.exit(0); }

  const chrome = CHROMES.find((p) => { try { return fs.existsSync(p); } catch (e) { return false; } });
  if (!chrome) { console.log("SKIPPED: no Chrome found (set CHROME_PATH)"); process.exit(0); }
  if (typeof WebSocket !== "function") { console.log("SKIPPED: Node needs global WebSocket (22+)"); process.exit(0); }

  const logo = "data:image/svg+xml;base64," + fs.readFileSync(SVG).toString("base64");
  const page = "<!doctype html><meta charset=utf-8><body style=\"margin:0;background:" + BG + "\"><canvas id=c></canvas>";
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "aura-icons-"));
  const child = spawn(chrome, [
    "--headless=new", "--remote-debugging-port=9361", "--user-data-dir=" + profile,
    "--no-first-run", "--disable-gpu", "--hide-scrollbars", "about:blank"
  ], { stdio: "ignore" });

  let cdp;
  try {
    cdp = await connect(9361);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Page.navigate", { url: "data:text/html;charset=utf-8," + encodeURIComponent(page) });
    await sleep(600);

    const out = await cdp.evalJs(`(async () => {
      const img = new Image();
      img.src = ${JSON.stringify(logo)};
      await img.decode();
      const draw = (size) => {
        const c = document.getElementById('c');
        c.width = size; c.height = size;
        const x = c.getContext('2d');
        x.fillStyle = ${JSON.stringify(BG)};
        x.fillRect(0, 0, size, size);
        x.imageSmoothingEnabled = true;
        x.imageSmoothingQuality = 'high';
        x.drawImage(img, 0, 0, size, size);
        return c.toDataURL('image/png');
      };
      /* native launcher / splash art: logo on the AURA midnight background */
      const art = (w, h, scale, opts) => {
        const o = opts || {};
        const c = document.getElementById('c');
        c.width = w; c.height = h;
        const x = c.getContext('2d');
        x.clearRect(0, 0, w, h);
        if (o.bg !== false) {
          x.fillStyle = ${JSON.stringify(BG)};
          if (o.round) { x.beginPath(); x.arc(w / 2, h / 2, Math.min(w, h) / 2, 0, Math.PI * 2); x.closePath(); x.fill(); }
          else x.fillRect(0, 0, w, h);
        }
        const s = Math.min(w, h) * scale;
        x.imageSmoothingEnabled = true;
        x.imageSmoothingQuality = 'high';
        x.save();
        if (o.round) { x.beginPath(); x.arc(w / 2, h / 2, Math.min(w, h) / 2, 0, Math.PI * 2); x.clip(); }
        x.drawImage(img, (w - s) / 2, (h - s) / 2, s, s);
        x.restore();
        return c.toDataURL('image/png');
      };
      const res = { s180: draw(180), s192: draw(192), s512: draw(512) };
      res.ios1024 = art(1024, 1024, 1);
      res.iosSplash = art(2732, 2732, 0.34);
      const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
      Object.keys(dens).forEach((d) => {
        const k = dens[d];
        res['launcher_' + d] = art(48 * k, 48 * k, 1);
        res['round_' + d] = art(48 * k, 48 * k, 0.86, { round: true });
        res['fore_' + d] = art(108 * k, 108 * k, 0.62, { bg: false });
      });
      /* splash sizes: port and land, same ratios as Capacitor's drawable folders */
      const splash = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };
      Object.keys(splash).forEach((d) => {
        const p = splash[d];
        res['splash_p_' + d] = art(p[0], p[1], 0.42);
        res['splash_l_' + d] = art(p[1], p[0], 0.42);
      });
      res.splashBase = art(480, 320, 0.42);
      return res;
    })()`);

    const b64 = (key) => String(out[key] || "").replace(/^data:image\/png;base64,/, "");
    const write = (rel, key) => {
      const data = b64(key);
      if (!data) throw new Error("empty canvas for " + rel);
      const buf = Buffer.from(data, "base64");
      fs.writeFileSync(path.join(ROOT, rel), buf);
    };
    /* the same art everywhere: any, maskable, apple-touch */
    write("assets/icons/icon-192.png", "s192");
    write("assets/icons/icon-512.png", "s512");
    write("assets/icons/maskable-192.png", "s192");
    write("assets/icons/maskable-512.png", "s512");
    write("icon-192.png", "s192");
    write("icon-512.png", "s512");
    write("apple-touch-icon.png", "s180");
    console.log("icons written: root icon-192/512 + apple-touch-icon + assets/icons (any + maskable)");

    /* iOS: 1024 app icon + 2732 launch art (only when the ios platform exists) */
    if (fs.existsSync(path.join(ROOT, "ios"))) {
      try {
        write("ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png", "ios1024");
        ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"].forEach((f) => {
          write("ios/App/App/Assets.xcassets/Splash.imageset/" + f, "iosSplash");
        });
        console.log("ios art written: AppIcon 1024 + Splash 2732");
      } catch (e) { console.log("ios art skipped: " + (e && e.message)); }
    }

    /* Android: launcher icons + splash in every density */
    try {
      const dens = ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"];
      dens.forEach((d) => {
        write("android/app/src/main/res/mipmap-" + d + "/ic_launcher.png", "launcher_" + d);
        write("android/app/src/main/res/mipmap-" + d + "/ic_launcher_round.png", "round_" + d);
        write("android/app/src/main/res/mipmap-" + d + "/ic_launcher_foreground.png", "fore_" + d);
      });
      dens.forEach((d) => {
        write("android/app/src/main/res/drawable-port-" + d + "/splash.png", "splash_p_" + d);
        write("android/app/src/main/res/drawable-land-" + d + "/splash.png", "splash_l_" + d);
      });
      write("android/app/src/main/res/drawable/splash.png", "splashBase");
      console.log("android art written: launcher (5 densities) + splash (port/land/base)");
    } catch (e) { console.log("android art skipped: " + (e && e.message)); }
  } catch (e) {
    console.log("FAILED: " + (e && e.message));
    process.exitCode = 1;
  } finally {
    try { if (cdp) cdp.ws.close(); } catch (e) {}
    try { child.kill(); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }
})();

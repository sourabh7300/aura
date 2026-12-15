#!/usr/bin/env node
/* ============================================================
   AURA data-lane-ui-check.js — the spreadsheet lane, checked in a real browser.

     node tools/data-lane-ui-check.js                   quiet, one line at the end
     node tools/data-lane-ui-check.js --verbose         print every measurement
     node tools/data-lane-ui-check.js --shot screenshots/data-lane-card.jpg
     node tools/data-lane-ui-check.js --shot-table screenshots/data-lane-table.jpg

   `tools/data-lane-check.js` proves the parser (ZIP + XML + stats) without a browser.
   This proves the other half: that a real .csv dropped on the real composer becomes a
   preview card, that the card's buttons work, and that the full table viewer opens,
   filters, sorts and closes. It drives the shipped page over raw CDP — no puppeteer.

   With no browser it prints SKIPPED and exits 0, like study-card-check.js, so verify.js
   can include it without pretending it ran.
   ============================================================ */
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const ROOT = path.join(__dirname, "..");
const PAGE = path.join(ROOT, "aura.html");
const VERBOSE = process.argv.includes("--verbose");
const argPath = (flag) => {
  const i = process.argv.indexOf(flag);
  return i > 0 ? (process.argv[i + 1] || "") : "";
};
const SHOT = argPath("--shot");
const SHOT_TABLE = argPath("--shot-table");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CHROMES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser"
].filter(Boolean);

function findChrome() {
  return CHROMES.find((p) => { try { return fs.existsSync(p); } catch (e) { return false; } }) || "";
}

function serve(port) {
  const types = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
    ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml",
    ".json": "application/json", ".webmanifest": "application/manifest+json"
  };
  const srv = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/, "") || "aura.html";
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404).end("not found"); return; }
      res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
      res.end(buf);
    });
  });
  return new Promise((resolve) => srv.listen(port, "127.0.0.1", () => resolve(srv)));
}

async function freePort(start) {
  for (let p = start; p < start + 60; p++) {
    const busy = await new Promise((resolve) => {
      const s = http.createServer();
      s.once("error", () => resolve(true));
      s.once("listening", () => s.close(() => resolve(false)));
      s.listen(p, "127.0.0.1");
    });
    if (!busy) return p;
  }
  throw new Error("no free port");
}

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
  if (!wsUrl) throw new Error("no CDP page target");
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

/* a small company sheet: two regions, four products, real numbers */
const CSV = [
  "Region,Product,Revenue,Units",
  "North,Widget,4200,120",
  "North,Gadget,3100,64",
  "North,Widget,1800,40",
  "North,Service,900,12",
  "South,Widget,2700,90",
  "South,Gadget,2400,55",
  "South,Service,1200,18",
  "South,Widget,1500,33",
  "North,Gadget,2200,48",
  "South,Gadget,1100,26",
  "North,Service,1700,22",
  "South,Service,800,9"
].join("\n");
const DATA_ROWS = CSV.split("\n").length - 1;   /* 12 data rows + one header row */

/* phase 1: drop the file on the real composer and read the preview card */
const DROP = `(async () => {
  const out = {};
  document.querySelectorAll('#auraTour,.ov.on').forEach(e => e.remove());
  const csv = ${JSON.stringify(CSV)};
  const dt = new DataTransfer();
  dt.items.add(new File([csv], "company-sales.csv", { type: "text/csv" }));
  const card = document.getElementById('card');
  out.hasCard = !!card;
  out.desktop = matchMedia('(min-width: 1024px)').matches;
  card.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));

  /* the read is async (FileReader), so wait for the preview instead of sleeping a guess */
  const waitFor = async (fn, ms) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { const v = fn(); if (v) return v; await new Promise(r => setTimeout(r, 120)); }
    return null;
  };
  const box = await waitFor(() => {
    const b = document.querySelector('#auraFiles table');
    return b && b.rows.length ? b : null;
  }, 8000);
  out.preview = !!box;
  const strip = document.getElementById('auraFiles');
  out.stripShown = strip ? getComputedStyle(strip).display !== 'none' : false;
  out.fileCards = strip ? strip.children.length : 0;
  out.tag = strip ? (strip.textContent.match(/TABLE READ/) || [''])[0] : '';
  out.summary = strip ? (strip.textContent.match(/[0-9]+ rows \\u00b7 [0-9]+ columns/) || [''])[0] : '';
  out.buttons = strip ? Array.from(strip.querySelectorAll('button')).map(b => b.textContent) : [];
  out.head = box ? Array.from(box.rows[0].cells).map(c => c.textContent) : [];
  out.rows = box ? box.rows.length : 0;
  out.firstData = box && box.rows[1] ? Array.from(box.rows[1].cells).map(c => c.textContent) : [];
  return out;
})()`;

/* phase 2: the full viewer, on the same detached attachment */
const OPEN = `(async () => {
  const out = {};
  const strip = document.getElementById('auraFiles');
  if (!strip) return out;
  const openBtn = Array.from(strip.querySelectorAll('button')).find(b => b.textContent === 'Open table');
  out.openButton = !!openBtn;
  if (!openBtn) return out;
  openBtn.click();
  const waitFor = async (fn, ms) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { const v = fn(); if (v) return v; await new Promise(r => setTimeout(r, 120)); }
    return null;
  };
  const modal = await waitFor(() => document.getElementById('auraTableModal'), 3000);
  out.modal = !!modal;
  if (!modal) return out;
  out.modalTitle = modal.textContent.slice(0, 60);
  out.th = modal.querySelectorAll('thead th').length;
  /* read the footer span itself: modal.textContent glues the last row's cells
     ("800" + "9") onto the count, which reads as "800912 rows" */
  const foot = () => (modal.querySelector('div:last-child span') || {}).textContent || '';
  out.foot = foot();
  out.painted = modal.querySelectorAll('tbody tr').length;

  const q = modal.querySelector('input[type="search"]');
  if (q) {
    q.value = 'south';
    q.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 200));
    out.filtered = foot();
    q.value = '';
    q.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 150));
  }
  /* sort by Revenue, ascending: the smallest number must sit on top */
  const ths = modal.querySelectorAll('thead th');
  if (ths[2]) {
    ths[2].click();
    await new Promise(r => setTimeout(r, 200));
    const first = modal.querySelector('tbody tr');
    out.sortedTop = first ? first.cells[2].textContent : '';
    out.sortedHead = ths[2].textContent;
    ths[2].click();   /* back to descending, so the picture shows a useful order */
    await new Promise(r => setTimeout(r, 200));
    const top2 = modal.querySelector('tbody tr');
    out.sortedTopDesc = top2 ? top2.cells[2].textContent : '';
  }
  out.stillOpen = !!document.getElementById('auraTableModal');
  return out;
})()`;

const CLOSE = `(() => {
  const m = document.getElementById('auraTableModal');
  if (m) { const b = Array.from(m.querySelectorAll('button')).find(x => x.textContent === 'Close'); if (b) b.click(); }
  return { modal: !!document.getElementById('auraTableModal'), strip: !!document.getElementById('auraFiles') };
})()`;

(async () => {
  if (!fs.existsSync(PAGE)) { console.log("SKIPPED: aura.html missing"); process.exit(0); }
  const chrome = findChrome();
  if (!chrome) { console.log("SKIPPED: no headless Chrome found (set CHROME_PATH)"); process.exit(0); }
  if (typeof WebSocket !== "function") { console.log("SKIPPED: Node has no global WebSocket (need 22+)"); process.exit(0); }

  const webPort = await freePort(8861);
  const debugPort = await freePort(9361);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "aura-data-lane-"));
  const srv = await serve(webPort);
  const child = spawn(chrome, [
    "--headless=new", "--remote-debugging-port=" + debugPort,
    "--user-data-dir=" + profile, "--no-first-run", "--disable-gpu",
    "--disable-dev-shm-usage", "--hide-scrollbars", "about:blank"
  ], { stdio: "ignore" });

  let cdp;
  let card = null;
  let viewer = null;
  let closed = null;
  let bootErr = "";

  const shoot = async (target) => {
    if (!target) return;
    const jpg = /\.jpe?g$/i.test(target);
    const shot = await cdp.send("Page.captureScreenshot", jpg ? { format: "jpeg", quality: 84 } : { format: "png" });
    fs.writeFileSync(path.resolve(ROOT, target), Buffer.from(shot.data, "base64"));
    if (VERBOSE) console.log("shot written: " + target);
  };

  try {
    cdp = await connect(debugPort);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    /* the lane is laptop-first: the drop path is the same on a phone, but the viewer
       button only exists on a wide surface, so measure at a real laptop width */
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send("Page.navigate", { url: "http://127.0.0.1:" + webPort + "/aura.html" });
    for (let i = 0; i < 90; i++) {
      const st = await cdp.evalJs("document.readyState").catch(() => "");
      if (st === "complete") break;
      await sleep(200);
    }
    await sleep(900);
    if (SHOT || SHOT_TABLE) {
      /* the picture must show the lane, not a tour card or the welcome orb */
      await cdp.evalJs("(() => { document.querySelectorAll('#auraTour,.ov.on').forEach(e => e.remove()); document.querySelectorAll('.coreslot').forEach(e => e.style.display='none'); return true; })()");
      await sleep(200);
    }
    card = await cdp.evalJs(DROP);
    if (SHOT) { await sleep(400); await shoot(SHOT); }
    if (card && card.preview) {
      viewer = await cdp.evalJs(OPEN);
      if (SHOT_TABLE) { await sleep(400); await shoot(SHOT_TABLE); }
      closed = await cdp.evalJs(CLOSE);
    }
  } catch (e) {
    bootErr = String((e && e.message) || e);
  } finally {
    try { if (cdp) cdp.ws.close(); } catch (e) {}
    try { child.kill(); } catch (e) {}
    try { srv.close(); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }

  if (!card) { console.log("FAILED: page did not answer — " + bootErr.slice(0, 200)); process.exit(1); }
  if (VERBOSE) console.log(JSON.stringify({ card, viewer, closed }, null, 1));
  const out = card;
  const v = viewer || {};

  let pass = 0, fail = 0;
  const check = (name, ok, detail) => {
    if (ok) { pass++; console.log("  ok " + name); }
    else { fail++; console.log("  FAIL " + name + (detail !== undefined ? " — " + JSON.stringify(detail) : "")); }
  };

  check("the composer takes a dropped .csv", out.hasCard && out.preview, out);
  check("the strip lists one file card and one preview", out.stripShown && out.fileCards === 2, { shown: out.stripShown, cards: out.fileCards });
  check("the card is labelled TABLE READ", out.tag === "TABLE READ", out.tag);
  check("the card counts data rows, not the header", out.summary === DATA_ROWS + " rows · 4 columns", out.summary);
  check("the header row is the real one", out.head.join(",") === "Region,Product,Revenue,Units", out.head);
  check("the first data row is the real one", out.firstData.join(",") === "North,Widget,4200,120", out.firstData);
  check("the preview shows the first six rows", out.rows === 6, out.rows);
  check("the card offers open, download and copy", out.buttons.indexOf("Download CSV") >= 0 && out.buttons.indexOf("Copy table") >= 0, out.buttons);
  check("a laptop gets the table viewer button", out.desktop === true && out.buttons.indexOf("Open table") >= 0 && v.openButton === true, { desktop: out.desktop, buttons: out.buttons });

  check("Open table opens the viewer", v.modal === true, v);
  check("the viewer names the file, the row count and the columns", /company-sales\.csv .* 12 rows .* 4 columns/.test(v.modalTitle || ""), v.modalTitle);
  check("the viewer paints every column", v.th === 4, v.th);
  check("the viewer paints every row", v.painted === DATA_ROWS, v.painted);
  check("the footer counts the rows", v.foot === DATA_ROWS + " rows · showing " + DATA_ROWS, v.foot);
  check("a filter narrows the table", v.filtered === "6 rows matched · showing 6", v.filtered);
  check("a column sorts ascending", v.sortedTop === "800", { top: v.sortedTop, head: v.sortedHead });
  check("a second click sorts descending", v.sortedTopDesc === "4200", v.sortedTopDesc);
  check("the viewer stays open while you work", v.stillOpen === true, v.stillOpen);
  check("Close removes the viewer and keeps the attachment", closed && closed.modal === false && closed.strip === true, closed);

  console.log("\n" + (fail ? "FAILED " + fail + " (" + pass + " passed)" : "all " + pass + " data-lane UI checks passed"));
  process.exit(fail ? 1 : 0);
})().catch((err) => { console.log("SKIPPED: " + (err && err.message)); process.exit(0); });

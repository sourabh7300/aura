#!/usr/bin/env node
/* ============================================================
   AURA ui-shell-check.js — the desktop shell, checked in a real browser.

     node tools/ui-shell-check.js              quiet, one line at the end
     node tools/ui-shell-check.js --verbose    print every measurement

   Covers the professional shell pieces added on 15 Dec 2026:
     · Chats has ONE search box (the old injected twin is gone)
     · `?` opens the shortcut list, Esc closes it, typing `?` in the box does not
     · Settings has the Keyboard card and the About card (version, build, links)
     · the command palette lists "Keyboard shortcuts"

   With no browser it prints SKIPPED and exits 0, like study-card-check.js.
   ============================================================ */
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const ROOT = path.join(__dirname, "..");
const PAGE = path.join(ROOT, "aura.html");
const VERBOSE = process.argv.includes("--verbose");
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

const STEP1 = `(async () => {
  const out = {};
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const nav = (name) => {
    const b = Array.from(document.querySelectorAll('#tabs button, nav button')).find(x => x.textContent.trim() === name);
    if (b) b.click();
    return !!b;
  };
  document.querySelectorAll('#auraTour,.ov.on').forEach(e => e.remove());

  /* 1. Chats: exactly one visible chat search box */
  out.chatsTab = nav('Chats');
  await wait(400);
  const visible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
  };
  out.chatSearchCount = Array.from(document.querySelectorAll('#p-chats input'))
    .filter(el => /search/i.test((el.placeholder || '') + ' ' + (el.id || '')) && visible(el)).length;
  out.oldTwin = !!document.getElementById('auraChatFind');
  out.chqVisible = visible(document.getElementById('chq'));
  out.chqPlaceholder = (document.getElementById('chq') || {}).placeholder || '';

  /* 2. '?' opens the shortcut list from the page */
  out.chatTab = nav('Chat');
  await wait(300);
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '?', shiftKey: true, bubbles: true }));
  await wait(200);
  const ov = document.getElementById('auraShortcutsOv');
  out.overlayOpen = !!(ov && ov.classList.contains('on') && visible(ov));
  out.rows = ov ? ov.querySelectorAll('[data-sc]').length : 0;
  out.rowText = ov ? Array.from(ov.querySelectorAll('[data-sc]')).map(r => r.textContent) : [];
  var dlg = ov ? ov.querySelector('[role="dialog"]') : null;
  out.dialogLabel = dlg ? dlg.getAttribute('aria-label') : '';

  /* Esc closes it */
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await wait(200);
  out.closedByEsc = !(ov && ov.classList.contains('on'));

  /* typing '?' in the composer must NOT open it */
  const inp = document.getElementById('inp');
  if (inp) {
    inp.focus();
    inp.dispatchEvent(new KeyboardEvent('keydown', { key: '?', shiftKey: true, bubbles: true }));
    await wait(150);
    out.typingIgnored = !(ov && ov.classList.contains('on'));
    inp.blur();
  } else { out.typingIgnored = false; }

  /* 3. Settings: Keyboard card + About card */
  out.setTab = nav('Settings');
  for (let i = 0; i < 40; i++) {
    if (document.getElementById('auraAboutCard') && document.getElementById('auraScCard')) break;
    await wait(150);
  }
  const about = document.getElementById('auraAboutCard');
  const sc = document.getElementById('auraScCard');
  out.aboutCard = !!about;
  out.scCard = !!sc;
  out.inGrid = !!(about && about.closest('.g2c'));
  const meta = document.querySelector('meta[name="aura-build"]');
  out.build = meta ? meta.getAttribute('content') : '';
  out.aboutText = about ? about.innerText : '';
  out.storeHref = about ? ((about.querySelector('a[href*="apps.microsoft.com"]') || {}).href || '') : '';
  out.githubHref = about ? ((about.querySelector('a[href*="github.com"]') || {}).href || '') : '';
  out.privacyHref = about ? ((about.querySelector('a[href*="privacy-policy"]') || {}).href || '') : '';

  /* the card's button opens the same shortcut list */
  const openBtn = document.getElementById('auraScOpen');
  out.scButton = !!openBtn;
  if (openBtn) {
    openBtn.click();
    await wait(200);
    out.openFromSettings = !!(ov && ov.classList.contains('on'));
    const closeBtn = document.getElementById('auraScClose');
    out.closeButton = !!closeBtn;
    if (closeBtn) closeBtn.click();
    await wait(150);
    out.closeButtonWorks = !(ov && ov.classList.contains('on'));
  }

  /* Support card: the sponsor lane, in the app */
  const sup = document.getElementById('auraSupportCard');
  out.supportCard = !!sup;
  out.sponsorHref = sup ? ((sup.querySelector('#auraSponsorBtn') || {}).href || '') : '';
  out.proofHref = sup ? ((sup.querySelector('#auraProofLink') || {}).href || '') : '';
  out.sheetHref = sup ? ((sup.querySelector('#auraSheetLink') || {}).href || '') : '';
  out.sponsorLive = sup ? ((sup.querySelector('#auraSponsorLive') || {}).textContent || '') : '';
  out.shareHref = sup ? ((sup.querySelector('#auraShareX') || {}).href || '') : '';
  out.outreachHref = sup ? ((sup.querySelector('#auraOutreachLink') || {}).href || '') : '';

  /* What's new notes open from About and close with the Close button */
  const wnBtn = document.getElementById('auraWhatsNew');
  out.wnButton = !!wnBtn;
  if (wnBtn) {
    wnBtn.click();
    await wait(200);
    const wn = document.getElementById('auraWhatsOv');
    out.wnOpen = !!(wn && wn.classList.contains('on'));
    out.wnRows = wn ? wn.querySelectorAll('[data-wn]').length : 0;
    const wc = document.getElementById('auraWnClose');
    if (wc) wc.click();
    await wait(150);
    out.wnClosed = !(wn && wn.classList.contains('on'));
  }
  /* Security card: opens the panel and lists live checks */
  const secCard = document.getElementById('auraSecurityCard');
  out.secCard = !!secCard;
  const secBtn = document.getElementById('auraSecOpen');
  if (secBtn) {
    secBtn.click();
    await wait(600);
    const so = document.getElementById('auraSecOv');
    out.secOpen = !!(so && so.classList.contains('on') && visible(so));
    out.secRows = so ? so.querySelectorAll('#auraSecChecks [data-sec]').length : 0;
    out.secMic = !!(so && so.querySelector('#auraSecMic'));
    out.secExport = !!(so && so.querySelector('#auraSecExport'));
    const sc2 = document.getElementById('auraSecClose');
    if (sc2) sc2.click();
    await wait(150);
    out.secClosed = !document.getElementById('auraSecOv');
  }
  /* the vector logo is wired as the favicon */
  const brandLink = document.querySelector('link[rel="icon"][type="image/svg+xml"]');
  out.brandHref = brandLink ? brandLink.getAttribute('href') : '';

  /* the Co-Pilot eye keeps clear of card buttons on a narrow desktop window */
  (function(){
    const eye = document.getElementById('auraCopLauncher');
    const page = document.querySelector('.panel.on .page');
    if (!eye || !page) { out.copEye = { ok: false, why: 'missing eye or page' }; return; }
    const er = eye.getBoundingClientRect(), pr = page.getBoundingClientRect();
    const cs = getComputedStyle(page);
    const contentRight = pr.right - parseFloat(cs.paddingRight || '0');
    out.copEye = { ok: er.width > 0 && contentRight <= er.left + 0.5, eyeLeft: Math.round(er.left), contentRight: Math.round(contentRight), pad: cs.paddingRight };
  })();

  /* 4. command palette lists the shortcut list */
  try {
    if (typeof window.cmOpen === 'function') {
      window.cmOpen();
      await wait(150);
      const list = document.getElementById('cml');
      out.paletteHasShortcuts = !!(list && /Keyboard shortcuts/i.test(list.textContent));
      out.paletteHasAbout = !!(list && /About AURA/i.test(list.textContent));
      document.querySelectorAll('.ov.on').forEach(o => o.classList.remove('on'));
    }
  } catch (e) { out.paletteErr = String(e && e.message); }

  /* 5. app launcher actions: Study, Support and Share must land somewhere real */
  const shell = window.AURA_APP_SHELL;
  const ci = document.getElementById('inp');
  out.shellPresent = !!(shell && typeof shell.runAction === 'function' && ci);
  if (out.shellPresent) {
    ci.value = '';
    out.studyAction = shell.runAction('study');
    await wait(250);
    const chatOn = !!(document.getElementById('p-chat') && document.getElementById('p-chat').classList.contains('on'));
    out.studyWired = out.studyAction === true && chatOn && /^quiz me on /.test(ci.value || '');
    ci.value = '';
    out.supportAction = shell.runAction('support');
    await wait(1200);
    const setOn = !!(document.getElementById('p-set') && document.getElementById('p-set').classList.contains('on'));
    const supCard = document.getElementById('auraSupportCard');
    let supVisible = false;
    if (supCard) {
      const r = supCard.getBoundingClientRect();
      supVisible = r.top < innerHeight && r.bottom > 0;
    }
    out.supportWired = out.supportAction === true && setOn && supVisible;
    ci.value = '';
    try { history.replaceState(null, '', location.pathname + '?action=share&title=Sample&text=Look%20at%20this%20link&url=https://example.com'); } catch (e) {}
    out.shareAction = shell.runAction('share');
    await wait(200);
    out.shareWired = out.shareAction === true && (ci.value || '').indexOf('Look at this link') >= 0 && (ci.value || '').indexOf('https://example.com') >= 0;
    ci.value = '';
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
  }

  /* 6. a live answer shows its source, date and checked time under the bubble */
  try {
    if (typeof window.addMsg === 'function') {
      const b = window.addMsg('a', 'Live fact answer', true);
      window.__auraLastReply = 'Live fact answer';
      window.__auraLastSource = { source: 'python.org', url: 'https://www.python.org/downloads/', date: '2026-10-14', line: 'Source: python.org \u00b7 2026-10-14 \u00b7 checked 2026-12-24 12:30 UTC' };
      await wait(900);
      const row = b.querySelector('.aura-srcline');
      const link = row ? row.querySelector('a') : null;
      out.sourceRow = { ok: !!(row && /Source: python\.org/.test(row.textContent || '') && /checked 2026-12-24 12:30 UTC/.test(row.textContent || '') && link && /python\.org/.test(link.href || '')), text: row ? row.textContent : '' };
      window.__auraLastReply = null;
      window.__auraLastSource = null;
      try { b.remove(); } catch (e) {}
      const b2 = window.addMsg('a', 'Unsafe source answer', true);
      window.__auraLastReply = 'Unsafe source answer';
      window.__auraLastSource = { source: 'bad source', url: 'javascript:alert(1)', date: 'date not stated', line: 'Source: bad source \u00b7 date not stated \u00b7 checked 2026-12-24 12:30 UTC' };
      await wait(900);
      const row2 = b2.querySelector('.aura-srcline');
      out.unsafeSourceRow = { ok: !!(row2 && !row2.querySelector('a') && /Source: bad source/.test(row2.textContent || '')), text: row2 ? row2.textContent : '' };
      window.__auraLastReply = null;
      window.__auraLastSource = null;
      try { b2.remove(); } catch (e) {}
    } else { out.sourceRow = { ok: false, why: 'no addMsg' }; }
  } catch (e) { out.sourceRow = { ok: false, why: String(e && e.message) }; }

  return out;
})()`;

/* Co-Pilot eye clearance, measured against the real card buttons at every
   small desktop size: fresh load, and after the panel was open during a resize */
const COP_OPEN = `(async () => {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const eye = document.getElementById('auraCopLauncher');
  if (!eye) return { opened: false, hidden: false };
  eye.click();
  await wait(350);
  const p = document.getElementById('auraCopPanel');
  return { opened: !!(p && getComputedStyle(p).display !== 'none'), hidden: getComputedStyle(eye).display === 'none' };
})()`;
const COP_CLOSE = `(async () => {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const c = document.getElementById('auraCopClose');
  if (c) c.click();
  await wait(350);
  const p = document.getElementById('auraCopPanel');
  return { panelOpen: !!(p && getComputedStyle(p).display !== 'none') };
})()`;
const COP_MEASURE = `(async () => {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const nav = (name) => {
    const b = Array.from(document.querySelectorAll('#tabs button, nav button')).find(x => x.textContent.trim() === name);
    if (b) b.click();
    return !!b;
  };
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) };
  };
  const shown = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
  };
  const hits = (a, b) => !!(a && b && a.w > 0 && b.w > 0 && a.l < b.r - 0.5 && a.r > b.l + 0.5 && a.t < b.b - 0.5 && a.b > b.t + 0.5);
  document.querySelectorAll('#auraTour,.ov.on').forEach(e => e.remove());
  await wait(400);
  const eye = document.getElementById('auraCopLauncher');
  const out = { innerW: innerWidth, innerH: innerHeight };
  const grab = async (btn, label) => {
    if (btn && btn.scrollIntoView) { try { btn.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e) {} await wait(250); }
    const er = rect(eye), br = rect(btn);
    const page = document.querySelector('.panel.on .page');
    return { label, text: btn ? btn.textContent.trim() : '', present: !!btn, eyeVisible: shown(eye), btnRect: br, eyeRect: er, overlap: hits(br, er), pad: page ? getComputedStyle(page).paddingRight : '' };
  };
  nav('Tools');
  await wait(900);
  out.tools = await grab(document.getElementById('wbBkImport'), 'Tools backup');
  nav('Settings');
  for (let i = 0; i < 40 && !document.getElementById('auraInstallBtn'); i++) await wait(100);
  await wait(150);
  out.settings = await grab(document.getElementById('auraInstallBtn'), 'Settings install');
  return out;
})()`;

(async () => {
  if (!fs.existsSync(PAGE)) { console.log("SKIPPED: aura.html missing"); process.exit(0); }
  const chrome = findChrome();
  if (!chrome) { console.log("SKIPPED: no headless Chrome found (set CHROME_PATH)"); process.exit(0); }
  if (typeof WebSocket !== "function") { console.log("SKIPPED: Node has no global WebSocket (need 22+)"); process.exit(0); }

  const webPort = await freePort(8871);
  const debugPort = await freePort(9371);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "aura-shell-"));
  const srv = await serve(webPort);
  const child = spawn(chrome, [
    "--headless=new", "--remote-debugging-port=" + debugPort,
    "--user-data-dir=" + profile, "--no-first-run", "--disable-gpu",
    "--disable-dev-shm-usage", "--hide-scrollbars", "about:blank"
  ], { stdio: "ignore" });

  let cdp, res = null, bootErr = "";
  try {
    cdp = await connect(debugPort);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send("Page.navigate", { url: "http://127.0.0.1:" + webPort + "/aura.html" });
    for (let i = 0; i < 90; i++) {
      const st = await cdp.evalJs("document.readyState").catch(() => "");
      if (st === "complete") break;
      await sleep(200);
    }
    await sleep(1200);
    res = await cdp.evalJs(STEP1);
    res.copMatrix = [];
    for (const [w, h] of [[1024, 600], [900, 560], [800, 520], [720, 480]]) {
      for (const mode of ["fresh", "close"]) {
        const startW = mode === "close" ? w + 140 : w;
        const startH = mode === "close" ? h + 80 : h;
        await cdp.send("Emulation.setDeviceMetricsOverride", { width: startW, height: startH, deviceScaleFactor: 1, mobile: false });
        await cdp.send("Page.navigate", { url: "http://127.0.0.1:" + webPort + "/aura.html?cop=" + mode + "&w=" + w + "&t=" + Date.now() });
        for (let i = 0; i < 90; i++) {
          const st = await cdp.evalJs("document.readyState").catch(() => "");
          if (st === "complete") break;
          await sleep(150);
        }
        await sleep(1300);
        let panelClosed = true, openedHidden = true;
        if (mode === "close") {
          const opened = await cdp.evalJs(COP_OPEN);
          openedHidden = !!(opened && opened.opened && opened.hidden);
          await cdp.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
          await sleep(300);
          const closed = await cdp.evalJs(COP_CLOSE);
          panelClosed = !(closed && closed.panelOpen);
        }
        const m = await cdp.evalJs(COP_MEASURE);
        res.copMatrix.push(Object.assign({ w, h, mode, panelClosed, openedHidden }, m || {}));
      }
    }
  } catch (e) {
    bootErr = String((e && e.message) || e);
  } finally {
    try { if (cdp) cdp.ws.close(); } catch (e) {}
    try { child.kill(); } catch (e) {}
    try { srv.close(); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }

  if (!res) { console.log("FAILED: page did not answer — " + bootErr.slice(0, 200)); process.exit(1); }
  if (VERBOSE) console.log(JSON.stringify(res, null, 1));
  const out = res;

  let pass = 0, fail = 0;
  const check = (name, ok, detail) => {
    if (ok) { pass++; console.log("  ok " + name); }
    else { fail++; console.log("  FAIL " + name + (detail !== undefined ? " — " + JSON.stringify(detail) : "")); }
  };

  check("Chats shows exactly one search box", out.chatsTab && out.chatSearchCount === 1 && !out.oldTwin && out.chqVisible, { n: out.chatSearchCount, twin: out.oldTwin });
  check("the remaining box is the real search", /search chats/i.test(out.chqPlaceholder || ""), out.chqPlaceholder);
  check("'?' opens the shortcut list", out.overlayOpen === true, out.overlayOpen);
  check("the list has 8 shortcuts", out.rows === 8, out.rows);
  check("the list names the real keys", out.rowText.some(t => /K/.test(t)) && out.rowText.some(t => /Alt \+ 1/.test(t)) && out.rowText.some(t => /Esc/.test(t)), out.rowText);
  check("the list is a labelled dialog", out.dialogLabel === "Keyboard shortcuts", out.dialogLabel);
  check("Esc closes the list", out.closedByEsc === true, out.closedByEsc);
  check("typing '?' in the composer is ignored", out.typingIgnored === true, out.typingIgnored);
  check("Settings has the Keyboard card", out.setTab && out.scCard === true, out.scCard);
  check("Settings has the About card in the grid", out.aboutCard === true && out.inGrid === true, { card: out.aboutCard, grid: out.inGrid });
  check("About shows the version and the live build", /Version 1\.0\.1\.0/.test(out.aboutText || "") && !!out.build && out.aboutText.indexOf(out.build) >= 0, { text: (out.aboutText || "").slice(0, 80), build: out.build });
  check("About links the Store, GitHub and the policy", /9MTCTX1DBQ4H/.test(out.storeHref || "") && /github\.com\/sourabh7300\/aura/.test(out.githubHref || "") && /privacy-policy/.test(out.privacyHref || ""), { store: out.storeHref, gh: out.githubHref });
  check("the Keyboard card opens the list", out.scButton && out.openFromSettings && out.closeButton && out.closeButtonWorks, { open: out.openFromSettings, close: out.closeButtonWorks });
  check("Settings has the Support AURA card with real links", out.supportCard === true && /github\.com\/sponsors\/sourabh7300/.test(out.sponsorHref || "") && /proof\.html/.test(out.proofHref || "") && /aura-sponsors\.md/.test(out.sheetHref || ""), { sponsor: out.sponsorHref, proof: out.proofHref, sheet: out.sheetHref });
  check("Support AURA shows GitHub Sponsors live and share buttons", /GitHub Sponsors is live/.test(out.sponsorLive || "") && /twitter\.com\/intent\/tweet/.test(out.shareHref || "") && /aura-sponsor-outreach\.md/.test(out.outreachHref || ""), { live: out.sponsorLive, share: out.shareHref, outreach: out.outreachHref });
  check("About opens the What's new notes", out.wnButton === true && out.wnOpen === true && out.wnRows >= 5 && out.wnClosed === true, { btn: out.wnButton, open: out.wnOpen, rows: out.wnRows, closed: out.wnClosed });
  check("the SVG brand mark is the favicon", /aura-mark\.svg/.test(out.brandHref || ""), out.brandHref);
  check("Settings has the Security card with a live panel", out.secCard === true && out.secOpen === true && out.secRows >= 6 && out.secMic === true && out.secExport === true, { card: out.secCard, open: out.secOpen, rows: out.secRows });
  check("the Security panel closes cleanly", out.secClosed === true, out.secClosed);
  check("the command palette lists both entries", out.paletteHasShortcuts === true && out.paletteHasAbout === true, { sc: out.paletteHasShortcuts, about: out.paletteHasAbout });
  check("the launcher Study shortcut lands in Chat with the study prompt", out.shellPresent === true && out.studyWired === true, { present: out.shellPresent, wired: out.studyWired });
  check("the launcher Support shortcut opens Settings on the Sponsor card", out.supportWired === true, out.supportWired);
  check("a shared text or link lands in the composer", out.shareWired === true, out.shareWired);
  check("a live answer shows its source, date and checked time", out.sourceRow && out.sourceRow.ok === true, out.sourceRow);
  check("a non-http source url is shown as text, not a link", out.unsafeSourceRow && out.unsafeSourceRow.ok === true, out.unsafeSourceRow);
  check("the Co-Pilot eye keeps clear of card buttons in a narrow window", out.copEye && out.copEye.ok === true, out.copEye);
  check("the Co-Pilot eye matrix ran at 8 size/state cases", (out.copMatrix || []).length === 8, (out.copMatrix || []).length);
  for (const m of (out.copMatrix || [])) {
    const t = m.tools || {}, s = m.settings || {};
    const ok = t.present === true && s.present === true && /backup/i.test(t.text || "") && /install/i.test(s.text || "") &&
      t.eyeVisible === true && s.eyeVisible === true && t.overlap === false && s.overlap === false &&
      (m.mode !== "close" || (m.panelClosed === true && m.openedHidden === true));
    check("Co-Pilot eye clears Tools backup and Settings Install at " + m.w + "x" + m.h + (m.mode === "close" ? " after panel close in a resized window" : " on a fresh load"), ok, m);
  }

  console.log("\n" + (fail ? "FAILED " + fail + " (" + pass + " passed)" : "all " + pass + " shell UI checks passed"));
  process.exit(fail ? 1 : 0);
})().catch((err) => { console.log("SKIPPED: " + (err && err.message)); process.exit(0); });

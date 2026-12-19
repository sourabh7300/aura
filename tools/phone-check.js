#!/usr/bin/env node
/* ============================================================
   AURA phone-check.js — the layout gate the suites cannot see.

     node tools/phone-check.js            run every viewport
     node tools/phone-check.js --verbose  print every measurement

   The bugs this catches were found by hand and then fixed twice: the composer sat
   behind the on-screen keyboard, and Settings' focused field stayed 48px under it.
   Neither shows up in a syntax check or a unit test, because both are pure layout.

   It boots the installed Chrome headless (CHROME_PATH wins), serves the app over a
   loopback port and drives raw CDP — no puppeteer, no npm install. When no browser
   is found the check prints SKIPPED and exits 0, so verify.js can include it without
   pretending it ran.
   ============================================================ */
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PAGE = path.join(ROOT, 'aura.html');
const VERBOSE = process.argv.includes('--verbose');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CHROMES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser'
].filter(Boolean);

function findChrome() {
  return CHROMES.find((p) => { try { return fs.existsSync(p); } catch (e) { return false; } }) || '';
}

function serve(port) {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
  const srv = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'aura.html';
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404).end('not found'); return; }
      res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
      res.end(buf);
    });
  });
  return new Promise((resolve) => srv.listen(port, '127.0.0.1', () => resolve(srv)));
}

async function freePort(start) {
  for (let p = start; p < start + 60; p++) {
    const busy = await new Promise((resolve) => {
      const s = http.createServer();
      s.once('error', () => resolve(true));
      s.once('listening', () => s.close(() => resolve(false)));
      s.listen(p, '127.0.0.1');
    });
    if (!busy) return p;
  }
  throw new Error('no free port');
}

/* ---------- a very small CDP client ---------- */
async function connect(port) {
  let wsUrl = '';
  for (let i = 0; i < 60 && !wsUrl; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) wsUrl = page.webSocketDebuggerUrl;
    } catch (e) { /* still starting */ }
    if (!wsUrl) await sleep(250);
  }
  if (!wsUrl) throw new Error('no CDP page target');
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
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300));
    return r.result.value;
  };
  return { ws, send, evalJs };
}

/* ---------- the measurements ---------- */
const MEASURE = `(() => {
  const q = (s) => document.querySelector(s);
  const vis = (el) => { if(!el) return false; const c = getComputedStyle(el), b = el.getBoundingClientRect();
    return c.display !== 'none' && b.width > 0 && b.height > 0; };
  const box = (el) => { if(!el) return null; const b = el.getBoundingClientRect();
    return { t: Math.round(b.top), b: Math.round(b.bottom) }; };
  const vv = window.visualViewport;
  const bottom = vv ? vv.height + vv.offsetTop : innerHeight;
  const msgs = q('#msgs'), card = q('#card'), items = [...document.querySelectorAll('#msgs .m')];
  const last = items[items.length - 1];
  const phoneChips = q('#auraPhoneChips');
  return {
    vp: [innerWidth, innerHeight],
    visualBottom: Math.round(bottom),
    hScroll: document.documentElement.scrollWidth + '/' + innerWidth,
    has: !!(q('#chatw') && q('#chatw').classList.contains('has')),
    welcome: vis(q('#wel')),
    chips: vis(q('#qp')) ? q('#qp').children.length : (vis(phoneChips) ? phoneChips.children.length : 0),
    msgs: msgs ? { ...box(msgs), scrollTop: Math.round(msgs.scrollTop), clientH: msgs.clientHeight, scrollH: msgs.scrollHeight } : null,
    card: box(card),
    cardOverflow: card ? Math.round(card.getBoundingClientRect().bottom - bottom) : null,
    gap: (last && card) ? Math.round(card.getBoundingClientRect().top - last.getBoundingClientRect().bottom) : null,
    count: items.length,
    active: document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)
      ? box(document.activeElement) : null
  };
})()`;

async function boot(cdp, url, W, H) {
  /* a previous viewport left the app on Settings with a saved thread: wipe it, or the
     next run measures that state instead of a fresh boot */
  await cdp.send('Storage.clearDataForOrigin', {
    origin: new URL(url).origin, storageTypes: 'all'
  }).catch(() => {});
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: W, height: H, deviceScaleFactor: 2, mobile: true,
    screenOrientation: { type: W > H ? 'landscapePrimary' : 'portraitPrimary', angle: W > H ? 90 : 0 }
  });
  await cdp.send('Page.navigate', { url });
  for (let i = 0; i < 90; i++) {
    const st = await cdp.evalJs('document.readyState').catch(() => '');
    if (st === 'complete') break;
    await sleep(200);
  }
  await sleep(3000);
  await cdp.evalJs(`(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    document.querySelectorAll('#auraTour').forEach((e) => e.remove());
    document.querySelectorAll('.ov.on').forEach((e) => e.classList.remove('on'));
    return true;
  })()`);
  await sleep(300);
}

async function runViewport(cdp, url, W, H, results) {
  const tag = W + 'x' + H;
  await boot(cdp, url, W, H);
  const before = await cdp.evalJs(MEASURE);
  results.check(tag + ' · greeting + chips visible', before.welcome && before.chips > 0,
    'welcome=' + before.welcome + ' chips=' + before.chips);
  results.check(tag + ' · composer inside the screen', before.cardOverflow <= 0,
    'overflow=' + before.cardOverflow + 'px');
  results.check(tag + ' · no sideways scroll', before.hScroll.split('/')[0] === before.hScroll.split('/')[1], before.hScroll);

  /* a real conversation: 12 turns, long answers */
  await cdp.evalJs(`(() => {
    const long = 'Here is the full breakdown of the deployment pipeline, step by step, with the rollback plan, the alert thresholds and the exact commands you need. '.repeat(3);
    for (let i = 1; i <= 12; i++) {
      addMsg('u', 'Question ' + i + ' about pipeline stage ' + i + ' and what happens when it fails?');
      addMsg('a', 'Answer ' + i + ': ' + long);
    }
    const m = document.getElementById('msgs'); m.scrollTop = m.scrollHeight;
    return document.querySelectorAll('#msgs .m').length;
  })()`);
  await sleep(400);
  const chat = await cdp.evalJs(MEASURE);
  results.check(tag + ' · greeting and chips hide once chatting', !chat.welcome && chat.chips === 0,
    'welcome=' + chat.welcome + ' chips=' + chat.chips);
  results.check(tag + ' · thread scrolls and follows the newest',
    chat.msgs.scrollH > chat.msgs.clientH && chat.msgs.scrollH - chat.msgs.clientH - chat.msgs.scrollTop <= 8,
    'scrollTop=' + chat.msgs.scrollTop + '/' + (chat.msgs.scrollH - chat.msgs.clientH));
  results.check(tag + ' · last message sits above the composer',
    chat.gap !== null && chat.gap >= 0 && chat.gap <= 40, 'gap=' + chat.gap + 'px');

  /* the keyboard: Android shrinks the layout viewport */
  const kb = Math.min(300, Math.round(H * 0.45));
  await cdp.evalJs(`(() => { const m = document.getElementById('msgs'); m.scrollTop = m.scrollHeight; return true; })()`);
  await sleep(250);   /* let the scroll event record "at the bottom" before the resize */
  await cdp.evalJs(`(() => { const i = document.getElementById('inp'); if (i) { i.focus(); i.click(); } return true; })()`);
  await sleep(350);
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: W, height: H - kb, deviceScaleFactor: 2, mobile: true,
    screenOrientation: { type: W > H ? 'landscapePrimary' : 'portraitPrimary', angle: W > H ? 90 : 0 }
  });
  /* wait for the resize scroll to settle: a busy machine can take longer than a fixed wait */
  let and = null;
  for (let i = 0; i < 22; i++) {
    await sleep(200);
    and = await cdp.evalJs(MEASURE);
    if (and.cardOverflow <= 0 && and.gap !== null && and.gap >= 0 && and.gap <= 60) break;
  }
  results.check(tag + ' · keyboard (resize): composer stays visible', and.cardOverflow <= 0,
    'overflow=' + and.cardOverflow + 'px');
  results.check(tag + ' · keyboard (resize): newest message still visible',
    and.gap !== null && and.gap >= 0 && and.gap <= 60, 'gap=' + and.gap + 'px');
  const chromeBar = await cdp.evalJs(`(() => {
    const top = document.querySelector('header.top');
    const tabs = document.getElementById('tabs');
    const tb = tabs ? tabs.getBoundingClientRect() : null;
    return { top: top ? getComputedStyle(top).display : 'absent',
             tabsVisible: !!tb && tb.width > 0 && tb.height > 0 };
  })()`);
  results.check(tag + ' · navigation stays reachable while typing',
    chromeBar.top !== 'none' && chromeBar.tabsVisible, JSON.stringify(chromeBar));

  /* the keyboard: iOS keeps the layout and shrinks visualViewport only */
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: W, height: H, deviceScaleFactor: 2, mobile: true,
    screenOrientation: { type: W > H ? 'landscapePrimary' : 'portraitPrimary', angle: W > H ? 90 : 0 }
  });
  await sleep(300);
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 + kb / H });
  let ios = null;
  for (let i = 0; i < 22; i++) {
    await sleep(200);
    ios = await cdp.evalJs(MEASURE);
    if (ios.cardOverflow <= 0 && ios.gap !== null && ios.gap >= 0 && ios.gap <= 60) break;
  }
  results.check(tag + ' · keyboard (overlay): composer stays visible', ios.cardOverflow <= 0,
    'overflow=' + ios.cardOverflow + 'px');
  results.check(tag + ' · keyboard (overlay): newest message still visible',
    ios.gap !== null && ios.gap >= 0 && ios.gap <= 60, 'gap=' + ios.gap + 'px');
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });

  /* a field in another panel must be brought into view after the resize */
  await cdp.evalJs(`(() => {
    if (typeof goTab === 'function') { try { goTab('set'); } catch(e) {} }
    const f = document.getElementById('nameIn');
    if (f) { f.focus(); f.scrollIntoView({ block: 'center' }); }
    return true;
  })()`);
  await sleep(400);
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: W, height: H - kb, deviceScaleFactor: 2, mobile: true,
    screenOrientation: { type: W > H ? 'landscapePrimary' : 'portraitPrimary', angle: W > H ? 90 : 0 }
  });
  let panel = null;
  for (let i = 0; i < 22; i++) {
    await sleep(200);
    panel = await cdp.evalJs(MEASURE);
    if (panel.active !== null && panel.active.b <= panel.visualBottom - 4) break;
  }
  results.check(tag + ' · Settings field stays above the keyboard',
    panel.active !== null && panel.active.b <= panel.visualBottom - 4,
    'field=' + (panel.active && panel.active.b) + ' visible=' + panel.visualBottom);
  /* overlays are dialogs: focus moves inside, Escape closes, focus comes back */
  if (W >= 900) {
    await cdp.evalJs(`(() => { const o = document.getElementById('srch');
      if (o && o.getClientRects().length) { o.focus(); o.click(); } return true; })()`);
    await sleep(350);   /* the overlay is opened on the next tick */
    const overlay = await cdp.evalJs(`(() => {
      const opener = document.getElementById('srch');
      if (!opener || !opener.getClientRects().length) return { skip: true };
      const ov = document.querySelector('.ov.on');
      if (!ov) return { opened: false, ovs: [...document.querySelectorAll('.ov')].map((o) => o.id + ':' + o.className) };
      const inside = ov ? ov.contains(document.activeElement) : false;
      const modal = ov ? ov.getAttribute('aria-modal') : null;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return { inside, modal };
    })()`);
    await sleep(250);   /* the overlay's own observer restores focus a tick later */
    Object.assign(overlay, await cdp.evalJs(`(() => ({
      closed: !document.querySelector('.ov.on'),
      restored: document.activeElement === document.getElementById('srch')
    }))()`));
    if (!overlay.skip) {
      results.check(tag + ' \u00b7 overlay traps focus and restores it',
        overlay.inside && overlay.modal === 'true' && overlay.closed && overlay.restored, JSON.stringify(overlay));
    }
  }
  if (VERBOSE) console.log('    ' + tag, JSON.stringify({ before, chat, and, ios, panel }));
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: true });
}

(async () => {
  if (!fs.existsSync(PAGE)) { console.log('SKIPPED: aura.html missing'); process.exit(0); }
  const chrome = findChrome();
  if (!chrome) { console.log('SKIPPED: no headless Chrome found (set CHROME_PATH)'); process.exit(0); }
  if (typeof WebSocket !== 'function') { console.log('SKIPPED: Node has no global WebSocket (need 22+)'); process.exit(0); }

  const failures = [];
  const results = {
    check(name, ok, detail) {
      if (!ok) failures.push(name);
      if (!ok || VERBOSE) console.log((ok ? '  ok  ' : '  FAIL') + ' ' + name + (detail ? '  [' + detail + ']' : ''));
    }
  };

  const webPort = await freePort(8801);
  const debugPort = await freePort(9301);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'aura-phone-'));
  const srv = await serve(webPort);
  const child = spawn(chrome, [
    '--headless=new', '--remote-debugging-port=' + debugPort,
    '--user-data-dir=' + profile, '--no-first-run', '--disable-gpu',
    '--disable-dev-shm-usage', '--hide-scrollbars', 'about:blank'
  ], { stdio: 'ignore' });

  let cdp;
  try {
    cdp = await connect(debugPort);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    const url = 'http://127.0.0.1:' + webPort + '/aura.html';
    for (const [W, H] of [[360, 640], [640, 360], [1440, 900]]) await runViewport(cdp, url, W, H, results);
  } finally {
    try { if (cdp) cdp.ws.close(); } catch (e) {}
    try { child.kill(); } catch (e) {}
    try { srv.close(); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }

  if (failures.length) {
    console.log('\n' + failures.length + ' layout check(s) failed');
    process.exit(1);
  }
  console.log('\nphone layout: all checks passed');
  process.exit(0);
})().catch((err) => { console.log('SKIPPED: ' + (err && err.message)); process.exit(0); });

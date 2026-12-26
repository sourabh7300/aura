#!/usr/bin/env node
/* ============================================================
   AURA mobile-check.js — drives mobile.html in headless Chrome.

     node tools/mobile-check.js            run the flow
     node tools/mobile-check.js --verbose  print every check

   Boots the installed Chrome headless (CHROME_PATH wins), serves the repo over
   loopback and mocks the backend with fetch so no keys or network are used.
   It checks: home layout at 360px, templates, streaming answer, markdown table
   and headings, photo saved in chat history after reload, offline error and
   auto-retry on reconnect, app lock PIN flow, share/copy transcript, delete all.
   When no browser is found it prints SKIPPED and exits 0.
   ============================================================ */
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PAGE = path.join(ROOT, 'mobile.html');
const VERBOSE = process.argv.includes('--verbose');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CHROMES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'
].filter(Boolean);
function findChrome() { return CHROMES.find((p) => { try { return fs.existsSync(p); } catch (e) { return false; } }) || ''; }

function serve(port) {
  const types = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
  const srv = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'mobile.html';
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

/* mock backend + browser stubs, injected before the app script runs */
const MOCK = `(() => {
  window.__mock = { offline: false, calls: 0, lastBody: null };
  window.__copied = "";
  try { Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); } catch (e) {}
  try { navigator.clipboard.writeText = function (t) { window.__copied = String(t); return Promise.resolve(); }; } catch (e) {}
  window.confirm = function () { return true; };
  var ANSWERS = [
    "## Plan\\n\\n| Item | Cost |\\n| --- | --- |\\n| Tea | 10 |\\n| Bus | 20 |\\n\\n> Note: mock answer.\\n\\nHello from mock AURA."
  ];
  function sse(text) {
    var enc = new TextEncoder();
    var a = text.slice(0, 40), b = text.slice(40, 90), c = text.slice(90);
    var body = new ReadableStream({
      start: function (ctl) {
        [a, b, c].forEach(function (p) { ctl.enqueue(enc.encode("data: " + JSON.stringify({ delta: p }) + "\\n\\n")); });
        ctl.enqueue(enc.encode("data: [DONE]\\n\\n"));
        ctl.close();
      }
    });
    return new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream; charset=utf-8" } });
  }
  function json(o) {
    return new Response(JSON.stringify(o), { status: 200, headers: { "Content-Type": "application/json" } });
  }
  window.fetch = function (url, opts) {
    var u = String(url || "");
    if (window.__mock.offline) return Promise.reject(new TypeError("Failed to fetch"));
    if (/\\/health/.test(u)) return Promise.resolve(json({ ok: true, build: "test", srcBuild: "test", keysLive: 3, keysTotal: 3, vision: true, search: "tavily" }));
    if (/\\/v1\\/chat\\/stream/.test(u)) {
      window.__mock.calls++;
      try { window.__mock.lastBody = JSON.parse((opts && opts.body) || "{}"); } catch (e) {}
      return Promise.resolve(sse(ANSWERS[0]));
    }
    if (/\\/v1\\/chat\\/completions/.test(u)) {
      return Promise.resolve(json({ model: "mock", choices: [{ message: { content: "Fallback answer" } }] }));
    }
    return Promise.resolve(new Response("{}", { status: 404, headers: { "Content-Type": "application/json" } }));
  };
})();`;

async function waitFor(cdp, expr, ms = 9000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { if (await cdp.evalJs(expr)) return true; } catch (e) { /* page moving */ }
    await sleep(150);
  }
  return false;
}
const setInput = (cdp, id, value) => cdp.evalJs(`(() => {
  const el = document.getElementById(${JSON.stringify(id)});
  el.value = ${JSON.stringify(value)};
  el.dispatchEvent(new Event("input", { bubbles: true }));
  return true;
})()`);

(async () => {
  if (!fs.existsSync(PAGE)) { console.log('SKIPPED: mobile.html missing'); process.exit(0); }
  const chrome = findChrome();
  if (!chrome) { console.log('SKIPPED: no headless Chrome found (set CHROME_PATH)'); process.exit(0); }
  if (typeof WebSocket !== 'function') { console.log('SKIPPED: Node has no global WebSocket (need 22+)'); process.exit(0); }

  const failures = [];
  const checks = {
    check(name, ok, detail) {
      if (!ok) failures.push(name);
      if (!ok || VERBOSE) console.log((ok ? '  ok  ' : '  FAIL') + ' ' + name + (detail ? '  [' + detail + ']' : ''));
      return ok;
    }
  };

  const webPort = await freePort(8841);
  const debugPort = await freePort(9341);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'aura-mobile-'));
  const srv = await serve(webPort);
  const child = spawn(chrome, [
    '--headless=new', '--remote-debugging-port=' + debugPort,
    '--user-data-dir=' + profile, '--no-first-run', '--disable-gpu',
    '--disable-dev-shm-usage', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', 'about:blank'
  ], { stdio: 'ignore' });
  const url = 'http://127.0.0.1:' + webPort + '/mobile.html';
  let cdp;
  const boot = async () => {
    await cdp.send('Page.navigate', { url });
    await waitFor(cdp, `document.readyState === "complete" && !!document.getElementById("input")`, 10000);
    await sleep(450);
  };
  const send = async (text) => {
    await setInput(cdp, 'input', text);
    await cdp.evalJs(`(() => { document.getElementById("sendBtn").click(); return true; })()`);
  };
  try {
    cdp = await connect(debugPort);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: MOCK });
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Network.enable');
    await boot();

    /* 1. fresh boot */
    const home = await cdp.evalJs(`(() => ({
      home: !document.getElementById("home").hidden,
      msgsHidden: document.getElementById("msgs").hidden,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      status: document.getElementById("statusText").textContent
    }))()`);
    checks.check('fresh boot shows the home screen without sideways scroll', home.home && home.msgsHidden && home.overflow <= 1, JSON.stringify(home));
    const online = await waitFor(cdp, `/Online/.test(document.getElementById("statusText").textContent)`, 4000);
    checks.check('status pill reads Online from mocked /health', online);

    /* 2. templates */
    await cdp.evalJs(`(() => { document.getElementById("tplBtn").click(); return true; })()`);
    await waitFor(cdp, `document.getElementById("tplWrap").classList.contains("open")`, 2500);
    const tpl = await cdp.evalJs(`(() => { const b = document.querySelectorAll("#tplBody .titem"); return { count: b.length, first: b[0] ? b[0].textContent : "" }; })()`);
    checks.check('template sheet lists 12 prompts across 4 groups', tpl.count === 12, JSON.stringify({ count: tpl.count }));
    await cdp.evalJs(`(() => { document.querySelector("#tplBody .titem").click(); return true; })()`);
    await sleep(200);
    const picked = await cdp.evalJs(`(() => ({ v: document.getElementById("input").value, open: document.getElementById("tplWrap").classList.contains("open") }))()`);
    checks.check('tapping a template fills the box and closes the sheet', /^Explain \[topic\]/.test(picked.v) && !picked.open, JSON.stringify(picked));

    /* 3. streaming answer + markdown table, headings, quote */
    await send('Hello');
    const answered = await waitFor(cdp, `(() => { const b = document.querySelectorAll("#msgs .row.assistant .bubble"); return b.length > 0 && /mock AURA/.test(b[b.length - 1].textContent) && !document.querySelector(".typing"); })()`, 9000);
    checks.check('streamed mock answer renders in the thread', answered);
    const md = await cdp.evalJs(`(() => {
      const last = document.querySelectorAll("#msgs .row.assistant .bubble");
      const b = last[last.length - 1];
      return {
        h3: b.querySelector("h3") ? b.querySelector("h3").textContent : "",
        th: [...b.querySelectorAll("table th")].map(x => x.textContent),
        rows: b.querySelectorAll("table tbody tr").length,
        quote: b.querySelector("blockquote") ? b.querySelector("blockquote").textContent : "",
        meta: b.parentElement.querySelectorAll(".meta button").length,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        userText: (document.querySelector("#msgs .row.user .bubble") || {}).textContent || ""
      };
    })()`);
    checks.check('markdown table renders with header and two rows', md.th.join('|') === 'Item|Cost' && md.rows === 2, JSON.stringify(md));
    checks.check('markdown heading and quote render', md.h3 === 'Plan' && /Note: mock answer/.test(md.quote));
    checks.check('assistant meta buttons and user bubble are present', md.meta >= 2 && md.userText === 'Hello');
    checks.check('wide table does not scroll the page sideways', md.overflow <= 1, 'overflow=' + md.overflow);
    const body = await cdp.evalJs(`window.__mock.lastBody`);
    checks.check('stream request carried the chat messages and a token budget',
      body && typeof body.max_tokens === 'number' && Array.isArray(body.messages) && body.messages.some(m => m.role === 'user' && m.content === 'Hello'), body && body.max_tokens);

    /* 4. photo attach is saved in history and comes back after reload */
    const before = await cdp.evalJs(`document.querySelectorAll("#msgs .row.assistant").length`);
    await cdp.evalJs(`(() => {
      const c = document.createElement("canvas"); c.width = 64; c.height = 64;
      const x = c.getContext("2d"); x.fillStyle = "#3fd0ff"; x.fillRect(0, 0, 64, 64);
      c.toBlob(function (blob) {
        const dt = new DataTransfer(); dt.items.add(new File([blob], "p.png", { type: "image/png" }));
        const inp = document.getElementById("file");
        inp.files = dt.files; inp.dispatchEvent(new Event("change", { bubbles: true }));
        window.__attached = true;
      }, "image/png");
      return true;
    })()`);
    const attached = await waitFor(cdp, `window.__attached === true && !document.getElementById("preview").hidden`, 4000);
    checks.check('photo picker shows the preview chip', attached);
    await send('What is in this photo?');
    const photoAnswered = await waitFor(cdp, `document.querySelectorAll("#msgs .row.assistant").length > ${before} && !document.querySelector(".typing")`, 9000);
    const photo = await cdp.evalJs(`(() => {
      const im = document.querySelector("#msgs .row.user img.thumb");
      return { answered: true, hasImg: !!im, src: im ? im.src.slice(0, 22) : "", saved: (localStorage.getItem("aura_mobile_v2") || "").indexOf("data:image/jpeg") >= 0 };
    })()`);
    checks.check('photo bubble renders and is saved into localStorage', photoAnswered && photo.hasImg && /^data:image\/jpeg/.test(photo.src) && photo.saved, JSON.stringify(photo));
    const visionCall = await cdp.evalJs(`(() => { const b = window.__mock.lastBody || {}; return JSON.stringify(b).indexOf("image_url") >= 0; })()`);
    checks.check('photo question sends an image_url part to the model', visionCall);
    await boot();
    const restored = await cdp.evalJs(`(() => {
      const im = document.querySelector("#msgs .row.user img.thumb");
      return { img: !!im, src: im ? im.src.slice(0, 22) : "", text: document.getElementById("msgs").textContent.slice(0, 100) };
    })()`);
    checks.check('saved photo and chat return after a reload', restored.img && /^data:image\/jpeg/.test(restored.src), JSON.stringify(restored));

    /* 5. history sheet has the saved chat */
    await cdp.evalJs(`(() => { document.getElementById("histBtn").click(); return true; })()`);
    await waitFor(cdp, `document.getElementById("histWrap").classList.contains("open")`, 2500);
    const hist = await cdp.evalJs(`(() => { const items = document.querySelectorAll("#histList .hitem"); return { n: items.length, txt: items[0] ? items[0].textContent : "" }; })()`);
    checks.check('history sheet lists the saved chat with a title', hist.n >= 1 && hist.txt.length > 3, JSON.stringify(hist));
    await cdp.evalJs(`(() => { document.querySelector('#histWrap [data-close="hist"]').click(); return true; })()`);
    await sleep(200);

    /* 6. new chat, offline error, auto retry on reconnect */
    await cdp.evalJs(`(() => { document.getElementById("newBtn").click(); return true; })()`);
    await sleep(250);
    const fresh = await cdp.evalJs(`(() => ({ home: !document.getElementById("home").hidden, rows: document.querySelectorAll("#msgs .row").length }))()`);
    checks.check('new chat button returns to the home screen', fresh.home && fresh.rows === 0, JSON.stringify(fresh));
    await cdp.evalJs(`(() => { window.__mock.offline = true; return true; })()`);
    await send('Offline question');
    const off = await waitFor(cdp, `(() => { const e = document.querySelector("#msgs .bubble.err"); return e && /offline/i.test(e.textContent); })()`, 6000);
    const offTxt = await cdp.evalJs(`(() => { const e = document.querySelector("#msgs .bubble.err"); return e ? e.textContent : ""; })()`);
    checks.check('offline send shows a clear offline message instead of a network error', off && /will send when the internet returns/.test(offTxt), offTxt);
    await cdp.evalJs(`(() => { window.__mock.offline = false; window.dispatchEvent(new Event("online")); return true; })()`);
    const retried = await waitFor(cdp, `(() => { const b = document.querySelectorAll("#msgs .row.assistant .bubble"); return !document.querySelector("#msgs .bubble.err") && b.length > 0 && /mock AURA/.test(b[b.length - 1].textContent) && !document.querySelector(".typing"); })()`, 9000);
    checks.check('question auto-sends and answers when the internet returns', retried);

    /* 7. app lock: set PIN, reload locks, wrong PIN fails, right PIN opens, turn off */
    await cdp.evalJs(`(() => { document.getElementById("setBtn").click(); return true; })()`);
    await waitFor(cdp, `document.getElementById("setWrap").classList.contains("open")`, 2500);
    await sleep(250);
    await cdp.evalJs(`(() => { document.getElementById("lockBtn").click(); return true; })()`);
    const formOpen = await cdp.evalJs(`!document.getElementById("lockForm").hidden`);
    checks.check('app lock button opens the PIN form', formOpen);
    await setInput(cdp, 'lockPin', '1234');
    await cdp.evalJs(`(() => { document.getElementById("lockSave").click(); return true; })()`);
    const lockSaved = await waitFor(cdp, `!!localStorage.getItem("aura_mobile_lock") && document.getElementById("lockForm").hidden`, 3000);
    checks.check('PIN is saved as a hash, not plain text', lockSaved && await cdp.evalJs(`(localStorage.getItem("aura_mobile_lock") || "").indexOf("1234") < 0 && localStorage.getItem("aura_mobile_lock").length >= 16`));
    await boot();
    const locked = await cdp.evalJs(`(() => ({ wrap: !document.getElementById("lockWrap").hidden, stored: !!localStorage.getItem("aura_mobile_lock") }))()`);
    checks.check('reopening the app shows the lock screen', locked.wrap && locked.stored, JSON.stringify(locked));
    await setInput(cdp, 'lockInput', '0000');
    await cdp.evalJs(`(() => { document.getElementById("lockUnlock").click(); return true; })()`);
    const wrong = await waitFor(cdp, `/Wrong PIN/.test(document.getElementById("lockErr").textContent)`, 3000);
    checks.check('wrong PIN keeps the lock and explains why', wrong && await cdp.evalJs(`!document.getElementById("lockWrap").hidden`));
    await setInput(cdp, 'lockInput', '1234');
    await cdp.evalJs(`(() => { document.getElementById("lockUnlock").click(); return true; })()`);
    const unlocked = await waitFor(cdp, `document.getElementById("lockWrap").hidden`, 3000);
    checks.check('right PIN unlocks the app', unlocked);
    await cdp.evalJs(`(() => { document.getElementById("setBtn").click(); return true; })()`);
    await sleep(250);
    await cdp.evalJs(`(() => { document.getElementById("lockBtn").click(); return true; })()`);
    await setInput(cdp, 'lockPin', '1234');
    await cdp.evalJs(`(() => { document.getElementById("lockSave").click(); return true; })()`);
    const lockOff = await waitFor(cdp, `!localStorage.getItem("aura_mobile_lock")`, 3000);
    checks.check('turning off app lock asks the current PIN and clears the lock', lockOff && await cdp.evalJs(`document.getElementById("lockBtn").getAttribute("aria-pressed") === "false"`));

    /* 8. share/copy transcript and delete all */
    await cdp.evalJs(`(() => { const b = document.getElementById("setWrap"); if (!b.classList.contains("open")) document.getElementById("setBtn").click(); return true; })()`);
    await sleep(300);
    await cdp.evalJs(`(() => { document.getElementById("exportBtn").click(); return true; })()`);
    const copied = await waitFor(cdp, `window.__copied.length > 20`, 3000);
    const copyText = await cdp.evalJs(`window.__copied`);
    checks.check('share/copy builds a transcript with both sides',
      copied && /You: Offline question/.test(copyText) && /AURA:/.test(copyText) && /mock AURA/.test(copyText), copyText.slice(0, 90));
    const beforeDelete = await cdp.evalJs(`JSON.parse(localStorage.getItem("aura_mobile_v2") || '{"chats":[]}').chats.length`);
    await cdp.evalJs(`(() => { const s = document.getElementById("setWrap"); if (!s.classList.contains("open")) document.getElementById("setBtn").click(); return true; })()`);
    await sleep(300);
    await cdp.evalJs(`(() => { document.getElementById("deleteAllBtn").click(); return true; })()`);
    await sleep(400);
    const wiped = await cdp.evalJs(`(() => ({
      home: !document.getElementById("home").hidden,
      n: JSON.parse(localStorage.getItem("aura_mobile_v2") || '{"chats":[]}').chats.length,
      lockKey: !!localStorage.getItem("aura_mobile_lock")
    }))()`);
    checks.check('delete all removes every chat and keeps the lock setting off',
      beforeDelete >= 2 && wiped.home && wiped.n === 0 && !wiped.lockKey, JSON.stringify({ beforeDelete, wiped }));
    await boot();
    const afterBoot = await cdp.evalJs(`(() => ({ home: !document.getElementById("home").hidden, n: JSON.parse(localStorage.getItem("aura_mobile_v2") || '{"chats":[]}').chats.length }))()`);
    checks.check('deleted chats stay gone after reload', afterBoot.home && afterBoot.n === 0, JSON.stringify(afterBoot));
  } finally {
    try { if (cdp) cdp.ws.close(); } catch (e) {}
    try { child.kill(); } catch (e) {}
    try { srv.close(); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }

  if (failures.length) {
    console.log('\n' + failures.length + ' mobile check(s) failed: ' + failures.join('; '));
    process.exit(1);
  }
  console.log('\nmobile app: all checks passed');
  process.exit(0);
})().catch((err) => { console.log('FAILED: ' + (err && err.stack ? err.stack.slice(0, 400) : err)); process.exit(1); });

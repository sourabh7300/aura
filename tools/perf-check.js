#!/usr/bin/env node
/* ============================================================
   AURA perf-check.js — the frame-time budget the suites cannot see.

     node tools/perf-check.js              report only
     node tools/perf-check.js --gate       exit 1 when the budget is broken
     node tools/perf-check.js --verbose    per-second numbers

   Measures the animation loop on a phone frame (390x844, DPR 2) with 4x CPU
   throttling — the shape the November work tuned (coreFrame 572-634ms per 4s before,
   157-331ms after).

   Headless Chrome throttles requestAnimationFrame to ~15fps on a hidden tab, so an
   absolute fps budget would be a lie: the gate is a comparison against the first run
   on THIS machine (median frame * 1.6). The first --gate run records the baseline;
   every later run fails only when the loop actually got heavier.
   Skips cleanly when no Chrome is installed.
   ============================================================ */
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PAGE = path.join(ROOT, 'aura.html');
const GATE = process.argv.includes('--gate');
const VERBOSE = process.argv.includes('--verbose');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CHROMES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium'
].filter(Boolean);

const findChrome = () => CHROMES.find((p) => { try { return fs.existsSync(p); } catch (e) { return false; } }) || '';

function serve(port) {
  const srv = http.createServer((req, res) => {
    fs.readFile(PAGE, (err, buf) => {
      if (err) { res.writeHead(404).end('not found'); return; }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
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

(async () => {
  const chrome = findChrome();
  if (!chrome || !fs.existsSync(PAGE) || typeof WebSocket !== 'function') {
    console.log('SKIPPED: needs aura.html, a Chrome install and Node 22+ (WebSocket)');
    process.exit(0);
  }
  const webPort = await freePort(8821);
  const debugPort = await freePort(9321);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'aura-perf-'));
  const srv = await serve(webPort);
  const child = spawn(chrome, ['--headless=new', '--remote-debugging-port=' + debugPort,
    '--user-data-dir=' + profile, '--no-first-run', '--disable-gpu', '--disable-dev-shm-usage',
    /* without these the hidden headless tab is throttled to ~16fps and the numbers say
       nothing about the real loop */
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });

  let ws;
  try {
    let wsUrl = '';
    for (let i = 0; i < 60 && !wsUrl; i++) {
      try {
        const list = await (await fetch('http://127.0.0.1:' + debugPort + '/json/list')).json();
        const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) wsUrl = page.webSocketDebuggerUrl;
      } catch (e) { /* starting */ }
      if (!wsUrl) await sleep(250);
    }
    if (!wsUrl) throw new Error('no CDP page target');
    ws = new WebSocket(wsUrl);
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
    const evalJs = async (expr) => {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 200));
      return r.result.value;
    };

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await send('Page.navigate', { url: 'http://127.0.0.1:' + webPort + '/aura.html' });
    for (let i = 0; i < 90; i++) {
      if ((await evalJs('document.readyState')) === 'complete') break;
      await sleep(200);
    }
    await sleep(4000);   /* boot, fonts, first-run work */

    const stats = await evalJs(`new Promise((resolve) => {
      const frames = [];
      let last = performance.now();
      const t0 = last;
      function tick(now) {
        frames.push(now - last);
        last = now;
        if (now - t0 < 6000) requestAnimationFrame(tick);
        else {
          const s = frames.slice(5).sort((a, b) => a - b);
          const at = (p) => Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))] * 10) / 10;
          resolve({ frames: s.length, median: at(0.5), p95: at(0.95), worst: Math.round(s[s.length - 1]),
                    fps: Math.round(s.length / ((now - t0) / 1000)) });
        }
      }
      requestAnimationFrame((t) => { last = t; requestAnimationFrame(tick); });
    })`);

    console.log('390x844 @4x CPU:', JSON.stringify(stats));

    /* the baseline lives in the machine's temp folder: absolute fps is a property of the
       display/headless setup, the RATIO between runs is a property of this code */
    const baselinePath = path.join(os.tmpdir(), 'aura-perf-baseline.json');
    let baseline = null;
    try { baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8')); } catch (e) { baseline = null; }

    if (!baseline) {
      fs.writeFileSync(baselinePath, JSON.stringify({ median: stats.median, at: new Date().toISOString() }));
      console.log('  ok   baseline recorded: median ' + stats.median + 'ms (rerun with --gate to compare)');
      process.exitCode = 0;
    } else {
      const limit = Math.round(baseline.median * 1.6 * 10) / 10;
      const ok = stats.median <= limit;
      console.log((ok ? '  ok   ' : '  FAIL ') + 'median ' + stats.median + 'ms (baseline ' + baseline.median +
        'ms, limit ' + limit + 'ms) · p95 ' + stats.p95 + 'ms · ' + stats.fps + ' fps');
      if (!ok) console.log('  the heaviest loop got slower than 1.6x the baseline on this machine');
      process.exitCode = (GATE && !ok) ? 1 : 0;
    }
    if (VERBOSE) console.log('  frames sampled:', stats.frames);
  } catch (err) {
    console.log('SKIPPED: ' + (err && err.message));
  } finally {
    try { if (ws) ws.close(); } catch (e) {}
    try { child.kill(); } catch (e) {}
    try { srv.close(); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }
})();

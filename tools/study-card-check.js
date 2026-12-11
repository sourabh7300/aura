#!/usr/bin/env node
/* ============================================================
   AURA study-card-check.js — the three study cards, checked by machine.

     node tools/study-card-check.js            quiet, one line at the end
     node tools/study-card-check.js --verbose  print every measurement

   The poll, the hint and the result reach the page as plain text from the server. The page
   turns that text into a card (studyPaint in aura.html). Until now that was checked by
   hand in the preview browser. This boots the installed Chrome headless over raw CDP —
   no puppeteer, no install — feeds the exact server text to addMsg(), and asserts:

     - a poll becomes a card with four option rows,
     - the timer is read from "Time: N seconds" and the bar is live,
     - the option click sends the number the server grades,
     - a hint and a result each become their own card,
     - plain text stays plain text.

   With no browser it prints SKIPPED and exits 0, like phone-check.js, so verify.js can
   include it without pretending it ran.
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
  const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json" };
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

/* ---------- a very small CDP client ---------- */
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

/* the three texts are copied from study.js, so the check fails when the page and the
   server disagree about the shape */
const POLL = "Study poll · college · light reactions\n\nTime: 75 seconds.\n\nIn photosynthesis, which molecule is split to release the oxygen gas?\n\n1) Carbon dioxide\n2) Water\n3) Glucose\n4) ATP\n\nReply with 1, 2, 3 or 4. Stuck? Reply \"hint\". I grade it and explain the answer.";
const HINT = "Hint · light reactions\n\nThe question asks: which molecule is split.\n\nLook for the input that is split, not the one that is made. Reply 1-4 when you pick.";
const GOOD = "Correct.\n\nWater is split at photosystem II, and oxygen leaves as a gas.\n\nSolved in 24s of 75s.\nThis topic: 2 right in the last 3.\n\nWant it slower? Reply \"samjhao\". Simpler question? Reply \"easy\". One more? Reply \"aur ek\".";
const BAD = "Not quite. The answer is 2) Water.\n\nWater is split at photosystem II, and oxygen leaves as a gas.\n\nYou took 96s. The timer was 75s, so this one counts as late.\nYou used 1 hint.\n\nWant it slower? Reply \"samjhao\".";

const RUN = `(async () => {
  const pollText = ${JSON.stringify(POLL)};
  const hintText = ${JSON.stringify(HINT)};
  const goodText = ${JSON.stringify(GOOD)};
  const badText = ${JSON.stringify(BAD)};
  document.querySelectorAll('#auraTour,.ov.on').forEach(e => e.remove());
  window.AURA_HOOKS = window.AURA_HOOKS || {};
  window.__sent = null;
  window.AURA_HOOKS.send = async (q) => { window.__sent = q; return 'ok'; };

  const pollEl = addMsg('a', pollText);
  const poll = pollEl.querySelector('.study');
  const timer = poll && poll.querySelector('.tm');
  const bar = poll && poll.querySelector('.bar i');
  const pollOut = {
    card: !!poll,
    opts: poll ? poll.querySelectorAll('.opt').length : 0,
    timer: timer ? timer.textContent : '',
    bar: bar ? getComputedStyle(bar).transform : '',
    chips: poll ? poll.querySelectorAll('.chip').length : 0,
    question: poll ? poll.querySelector('.q').textContent : ''
  };
  /* the page's reply watcher used to write the raw text into the newest bubble a second
     after the card appeared, which wiped the card. It must leave a card alone. */
  window.__auraLastReply = pollText;
  await new Promise(r => setTimeout(r, 1600));
  pollOut.survived = !!(pollEl.querySelector('.study'));
  if (poll) poll.querySelectorAll('.opt')[1].click();
  await new Promise(r => setTimeout(r, 1500));
  pollOut.sent = window.__sent;
  pollOut.locked = poll ? poll.querySelectorAll('.opt.lock').length : 0;
  pollOut.picked = poll ? poll.querySelector('.opt.pick') && poll.querySelector('.opt.pick').textContent : '';

  const hintEl = addMsg('a', hintText);
  const hint = hintEl.querySelector('.study');
  const hintOut = {
    card: !!hint,
    head: hint ? hint.querySelector('.lv').textContent : '',
    body: hint ? hint.querySelector('.body').textContent.slice(0, 30) : '',
    chips: hint ? hint.querySelectorAll('.chip').length : 0
  };

  const goodEl = addMsg('a', goodText);
  const good = goodEl.querySelector('.study');
  const goodOut = {
    card: !!good,
    ok: !!(good && good.classList.contains('ok')),
    head: good ? good.querySelector('.lv').textContent : '',
    meta: good ? good.querySelector('.meta').textContent : '',
    chips: good ? good.querySelectorAll('.chip').length : 0
  };

  const badEl = addMsg('a', badText);
  const bad = badEl.querySelector('.study');
  const badOut = {
    card: !!bad,
    no: !!(bad && bad.classList.contains('no')),
    head: bad ? bad.querySelector('.lv').textContent : '',
    meta: bad ? bad.querySelector('.meta').textContent : '',
    timer: bad ? bad.querySelector('.tm').textContent : ''
  };

  const plainEl = addMsg('a', 'Here is a normal answer with no study text in it.');
  const plainOut = { card: !!plainEl.querySelector('.study') };

  const leadEl = addMsg('a', "Let's make it concrete. One small question on water cycle.\\n\\n" + pollText);
  const lead = leadEl.querySelector('.study');
  const leadOut = {
    card: !!lead,
    lead: lead && lead.querySelector('.lead') ? lead.querySelector('.lead').textContent : '',
    opts: lead ? lead.querySelectorAll('.opt').length : 0
  };

  const olderEl = addMsg('a', pollText, true);
  const older = olderEl.querySelector('.study');
  const olderOut = { card: !!older, locked: older ? older.querySelectorAll('.opt.lock').length : 0, timer: older ? older.querySelector('.tm').textContent : '' };

  return { poll: pollOut, hint: hintOut, good: goodOut, bad: badOut, plain: plainOut, lead: leadOut, older: olderOut };
})()`;

(async () => {
  if (!fs.existsSync(PAGE)) { console.log("SKIPPED: aura.html missing"); process.exit(0); }
  const chrome = findChrome();
  if (!chrome) { console.log("SKIPPED: no headless Chrome found (set CHROME_PATH)"); process.exit(0); }
  if (typeof WebSocket !== "function") { console.log("SKIPPED: Node has no global WebSocket (need 22+)"); process.exit(0); }

  const webPort = await freePort(8841);
  const debugPort = await freePort(9341);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "aura-study-card-"));
  const srv = await serve(webPort);
  const child = spawn(chrome, [
    "--headless=new", "--remote-debugging-port=" + debugPort,
    "--user-data-dir=" + profile, "--no-first-run", "--disable-gpu",
    "--disable-dev-shm-usage", "--hide-scrollbars", "about:blank"
  ], { stdio: "ignore" });

  let cdp;
  let out = null;
  let bootErr = "";
  try {
    cdp = await connect(debugPort);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Page.navigate", { url: "http://127.0.0.1:" + webPort + "/aura.html" });
    for (let i = 0; i < 90; i++) {
      const st = await cdp.evalJs("document.readyState").catch(() => "");
      if (st === "complete") break;
      await sleep(200);
    }
    await sleep(800);
    out = await cdp.evalJs(RUN);
  } catch (e) {
    bootErr = String((e && e.message) || e);
  } finally {
    try { if (cdp) cdp.ws.close(); } catch (e) {}
    try { child.kill(); } catch (e) {}
    try { srv.close(); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }

  /* a page that loads but throws is a real regression, not a skip: the earlier version
     exited 0 here, so a broken script passed the gate without a word (11 Dec) */
  if (!out) { console.log("FAILED: page did not answer — " + bootErr.slice(0, 200)); process.exit(1); }
  if (VERBOSE) console.log(JSON.stringify(out, null, 1));

  let pass = 0, fail = 0;
  const check = (name, ok, detail) => {
    if (ok) { pass++; console.log("  ok " + name); }
    else { fail++; console.log("  FAIL " + name + (detail !== undefined ? " — " + JSON.stringify(detail) : "")); }
  };

  check("the poll text becomes a card", out.poll.card, out.poll);
  check("the poll has four option rows", out.poll.opts === 4, out.poll.opts);
  check("the question is carried into the card", /which molecule is split/.test(out.poll.question), out.poll.question);
  /* one tick can land between the paint and the read, so 1:14 is the same answer */
  check("the timer is read from the text (75s = 1:15)", /^1:1[45]$/.test(out.poll.timer), out.poll.timer);
  check("the timer bar is painted", out.poll.bar !== "none" && out.poll.bar !== "", out.poll.bar);
  check("the poll offers hint and explain", out.poll.chips === 2, out.poll.chips);
  check("the card survives the reply watcher", out.poll.survived === true, out.poll.survived);
  check("an option click sends the number", out.poll.sent === "2", out.poll.sent);
  check("the picked row stays, the rest lock", out.poll.locked === 3 && /Water/.test(out.poll.picked || ""), { locked: out.poll.locked, picked: out.poll.picked });

  check("the hint text becomes a card", out.hint.card, out.hint);
  check("the hint card is labelled Hint", out.hint.head === "Hint", out.hint.head);
  check("the hint body is kept", out.hint.body.length > 10, out.hint.body);

  check("a correct result becomes a card", out.good.card && out.good.ok, out.good);
  check("the correct card says Correct", out.good.head === "Correct", out.good.head);
  check("the correct card carries the score line", /This topic/.test(out.good.meta), out.good.meta);
  check("the result offers explain, easier, next", out.good.chips === 3, out.good.chips);

  check("a wrong result is marked, not green", out.bad.card && out.bad.no && out.bad.head === "Not quite", out.bad);
  check("a late answer says so in the header", /^96s . late$/.test(out.bad.timer), out.bad.timer);

  check("plain text stays plain", out.plain.card === false, out.plain);
  check("a lead line sits above the poll card", out.lead.card && /make it concrete/.test(out.lead.lead) && out.lead.opts === 4, out.lead);
  check("a replayed poll is locked, not clicked", out.older.card && out.older.locked === 4, out.older);
  check("a replayed poll shows the limit, not a countdown", out.older.timer === "75s", out.older.timer);

  console.log("\n" + (fail ? "FAILED " + fail + " (" + pass + " passed)" : "all " + pass + " study card checks passed"));
  process.exit(fail ? 1 : 0);
})().catch((err) => { console.log("SKIPPED: " + (err && err.message)); process.exit(0); });

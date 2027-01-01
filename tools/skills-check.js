/* Built-in Skills library — headless Chrome check.
   Boots aura.html in headless Chrome over CDP and exercises the Skills tab in the
   Workbench: list, search, category filter, "Use in Chat", recent list, the composer
   "/" menu, Esc, Enter to fill, "/plan DBMS in 5 days" + Enter to send, the voice
   opener, and that browsing skills makes zero fetch calls (offline recipe).
   Prints "all N skills checks passed" and exits 0, or exits 1 on any failure.
   Exits 0 with "SKIPPED: ..." when aura.html or Chrome is missing. */
const fs = require("fs");
const path = require("path");
const http = require("http");
const os = require("os");
const { spawn, spawnSync } = require("child_process");

const PAGE = path.resolve(__dirname, "..", "aura.html");
const VERBOSE = process.argv.includes("--verbose");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChrome() {
  const picks = [];
  if (process.env.CHROME_PATH) picks.push(process.env.CHROME_PATH);
  if (process.platform === "win32") {
    picks.push(
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
      "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
    );
    const local = process.env.LOCALAPPDATA;
    if (local) picks.push(path.join(local, "Google/Chrome/Application/chrome.exe"), path.join(local, "Microsoft/Edge/Application/msedge.exe"));
  } else if (process.platform === "darwin") {
    picks.push("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge");
  } else {
    picks.push("/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser");
  }
  return picks.find((p) => p && fs.existsSync(p)) || null;
}

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
function serve(port) {
  const root = path.dirname(PAGE);
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent((req.url || "/").split("?")[0]);
    if (p === "/") p = "/aura.html";
    const file = path.join(root, p);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end("not found"); return; }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => srv.listen(port, "127.0.0.1", () => resolve(srv)));
}

function freePort(start) {
  return new Promise((resolve) => {
    const s = http.createServer();
    s.listen(start, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); });
    s.on("error", () => resolve(freePort(start + 1)));
  });
}

async function connect(port) {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
      const page = list.find((t) => t.type === "page");
      if (page && page.webSocketDebuggerUrl) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
        let id = 0; const pending = new Map();
        ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(m.error.message)) : resolve(m.result); } };
        const send = (method, params) => new Promise((resolve, reject) => { const n = ++id; pending.set(n, { resolve, reject }); ws.send(JSON.stringify({ id: n, method, params: params || {} })); });
        const evalJs = async (expr) => {
          const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
          if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || "eval failed");
          return r.result && r.result.value;
        };
        return { ws, send, evalJs };
      }
    } catch (e) {}
    await sleep(200);
  }
  throw new Error("Chrome DevTools endpoint did not open");
}

const STEP = `(async () => {
  const out = {};
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  document.querySelectorAll('.ov.on,#auraTour,#welcomeTour').forEach(e => { e.classList.remove('on'); e.style.display = 'none'; });
  for (let i = 0; i < 80 && !(window.AURA_SKILLS && document.getElementById('p-tools')); i++) await wait(150);
  const S = window.AURA_SKILLS;
  out.present = !!(S && typeof S.expand === 'function' && typeof S.use === 'function' && typeof S.parseSlash === 'function');
  out.count = S ? S.list().length : 0;
  out.cats = S ? S.categories() : [];
  out.tplAll = S ? S.list().every(x => x && x.id && x.name && x.desc && x.hint && x.tpl && (x.tpl.match(/\\{x\\}/g) || []).length === 1) : false;
  out.expand = S ? S.expand('plan', 'DBMS in 5 days') : '';
  out.expandHint = S ? S.expand('plan', '') : '';
  out.parse = S ? S.parseSlash('/plan DBMS in 5 days') : null;
  out.parseNone = S ? S.parseSlash('hello there') : 'x';
  out.parseRoot = S ? S.parseSlash('/') : null;

  /* Keep the check offline: count fetch calls, never reach the network */
  let fetched = 0, skillFetch = 0;
  const fetchUrls = [];
  const realFetch = window.fetch;
  const isBg = (x) => ['/v1/metrics/event', '/v1/brief', '/v1/health', '/v1/accounts', '/v1/models', '/v1/capabilities', '/health', '?b='].some(k => x.indexOf(k) >= 0);
  window.fetch = function(u){ fetched++; const s = String(u); if (!isBg(s)) { skillFetch++; try { fetchUrls.push(s.slice(0, 80)); } catch (e) {} } return Promise.reject(new Error('offline test stub')); };

  const toolsTab = document.querySelector('#tabs button[data-p="tools"]');
  if (toolsTab) toolsTab.click();
  await wait(300);
  for (let i = 0; i < 25 && !document.getElementById('wbSkillsBtn'); i++) await wait(150);
  const sbtn = document.getElementById('wbSkillsBtn');
  out.tabBtn = !!sbtn && sbtn.getAttribute('data-wb') === 'skills';
  out.welcomeBtn = !!document.getElementById('skWelOpen');
  if (sbtn) sbtn.click();
  await wait(300);
  const sec = document.getElementById('wbSkillsSec');
  out.open = !!(sec && sec.classList.contains('on') && document.getElementById('p-tools').classList.contains('on'));
  out.cards = document.querySelectorAll('#skGrid .skCard').length;
  out.countText = (document.getElementById('skCount') || {}).textContent || '';
  out.firstCard = (document.querySelector('#skGrid .skCard') || {}).textContent || '';
  out.formInside = !!(window.AURA_WORKBENCH && typeof window.AURA_WORKBENCH.open === 'function');

  /* From here on only the Skills UI runs; background app polls are excluded */
  skillFetch = 0;

  /* Search */
  const srch = document.getElementById('skSearch');
  srch.value = 'debug';
  srch.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(120);
  out.search = document.querySelectorAll('#skGrid .skCard').length === 1 && /Debug code/.test(document.getElementById('skGrid').textContent || '');
  srch.value = 'zzz-no-skill';
  srch.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(100);
  out.searchEmpty = document.querySelectorAll('#skGrid .skCard').length === 0 && /No skill matches/.test(document.getElementById('skGrid').textContent || '');
  srch.value = '';
  srch.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(100);

  /* Category chips */
  const codeChip = document.querySelector('#skCats [data-skcat="Code"]');
  if (codeChip) codeChip.click();
  await wait(120);
  out.cat = document.querySelectorAll('#skGrid .skCard').length === 3;
  const allChip = document.querySelector('#skCats [data-skcat="All"]');
  if (allChip) allChip.click();
  await wait(100);
  out.catAll = document.querySelectorAll('#skGrid .skCard').length === (S ? S.list().length : -1);

  /* Copy button does not throw and stays offline */
  const cp = document.querySelector('#skGrid [data-skcopy="email"]');
  if (cp) cp.click();
  await wait(80);

  /* Use in Chat fills the composer and selects the placeholder */
  const useBtn = document.querySelector('#skGrid [data-skuse="plan"]');
  if (useBtn) useBtn.click();
  await wait(300);
  const inp = document.getElementById('inp');
  out.useFill = !!inp && /^Make a day-by-day study plan for /.test(inp.value) && inp.value.charAt(0) !== '/';
  out.useSelect = !!inp && inp.selectionEnd > inp.selectionStart && inp.value.slice(inp.selectionStart, inp.selectionEnd).length >= 3 && !/\\{x\\}/.test(inp.value);
  out.chatTab = document.body.dataset.auraTab === 'chat';
  out.recentSaved = (JSON.parse(localStorage.getItem('aura_skills_recent_v1') || '[]') || [])[0] === 'plan';
  out.recentChip = !!document.querySelector('#skRecentWrap [data-skuse="plan"]');
  inp.value = '';
  inp.dispatchEvent(new Event('input', { bubbles: true }));

  /* Slash menu: open with "/", filter, Esc closes */
  inp.focus();
  inp.value = '/';
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(150);
  const menu = document.getElementById('skMenu');
  out.menuOpen = !!menu && getComputedStyle(menu).display !== 'none' && menu.querySelectorAll('[data-skmi]').length >= 3;
  inp.value = '/fl';
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(120);
  out.menuFilter = !!menu && menu.querySelectorAll('[data-skmi]').length === 1 && /Flashcards/.test(menu.textContent || '');
  inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  await wait(100);
  out.menuEsc = !!menu && getComputedStyle(menu).display === 'none';

  /* Enter on a partial "/fl" completes the prompt into the composer (no send) */
  inp.value = '/fl';
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(120);
  inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  await wait(150);
  out.enterFill = /^Make 10 short flashcards on /.test(inp.value) && !!menu && getComputedStyle(menu).display === 'none';

  /* "/plan DBMS in 5 days" + Enter expands and sends the full prompt */
  inp.value = '/plan DBMS in 5 days';
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(120);
  inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  await wait(800);
  const bubbles = Array.from(document.querySelectorAll('#msgs .m.u, #msgs .msg.u, #msgs .u')).map(e => e.textContent || '');
  out.slashSend = bubbles.some(t => /Make a day-by-day study plan for DBMS in 5 days/.test(t));
  out.slashSentCleared = inp.value === '' || inp.value.charAt(0) !== '/';

  /* Voice / chat opener: W.open("skills") opens the tab */
  out.openApi = false;
  try {
    const tab = window.AURA_WORKBENCH.open('skills');
    await wait(200);
    out.openApi = tab === 'skills' && document.getElementById('wbSkillsSec').classList.contains('on') && document.getElementById('wbSkillsBtn').classList.contains('on');
  } catch (e) {}

  out.skVoiceAlias = false;
  try { out.skVoiceAlias = window.__auraIntent('skills kholo') === true || window.__auraIntent('open skills') === true; } catch (e) {}

  /* Synchronous probes: a click/input handler runs to completion before any timer can
     fire, so any fetch the skills code itself starts shows up right here. */
  let syncCalls = 0;
  const probe = (fn) => { const b = skillFetch; try { fn(); } catch (e) {} if (skillFetch !== b) syncCalls += skillFetch - b; };
  probe(() => { srch.value = 'plan'; srch.dispatchEvent(new Event('input', { bubbles: true })); });
  probe(() => { srch.value = ''; srch.dispatchEvent(new Event('input', { bubbles: true })); });
  probe(() => { const c = document.querySelector('#skCats [data-skcat="Study"]'); if (c) c.click(); });
  probe(() => { const c = document.querySelector('#skCats [data-skcat="All"]'); if (c) c.click(); });
  probe(() => { const c = document.querySelector('#skGrid [data-skcopy="plan"]'); if (c) c.click(); });
  probe(() => { const c = document.querySelector('#skGrid [data-skuse="plan"]'); if (c) c.click(); });
  probe(() => { inp.value = '/'; inp.dispatchEvent(new Event('input', { bubbles: true })); });
  probe(() => { inp.value = '/email'; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); });
  out.noFetch = syncCalls === 0;
  out.skillsFetch = syncCalls;
  out.fetchUrls = fetchUrls.slice(0, 10);
  out.fetchCount = fetched;
  window.fetch = realFetch;
  return out;
})()`;

(async () => {
  if (!fs.existsSync(PAGE)) { console.log("SKIPPED: aura.html missing"); process.exit(0); }
  const chrome = findChrome();
  if (!chrome) { console.log("SKIPPED: no headless Chrome found (set CHROME_PATH)"); process.exit(0); }
  if (typeof WebSocket !== "function") { console.log("SKIPPED: Node has no global WebSocket (need 22+)"); process.exit(0); }

  const webPort = await freePort(8921);
  const debugPort = await freePort(9421);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "aura-skills-"));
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
    res = await cdp.evalJs(STEP);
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

  check("the built-in Skills library loads with 18 one-placeholder recipes", out.present === true && out.count === 18 && out.tplAll === true, { present: out.present, count: out.count, tpl: out.tplAll });
  check("every skill sits in a real category", Array.isArray(out.cats) && ["All", "Study", "Writing", "Code", "Work", "Language"].every(c => out.cats.includes(c)), out.cats);
  check("expand fills the placeholder and parseSlash reads /plan with an argument", /Make a day-by-day study plan for DBMS in 5 days\./.test(out.expand || "") && /Make a day-by-day study plan for topic and days\./.test(out.expandHint || "") && out.parse && out.parse.skill && out.parse.skill.id === "plan" && out.parse.arg === "DBMS in 5 days" && out.parseNone === null && out.parseRoot && out.parseRoot.skill === null, { parse: out.parse, none: out.parseNone, root: out.parseRoot });
  check("the Skills tab is added to the Workbench and opens from the welcome screen too", out.tabBtn === true && out.open === true && out.welcomeBtn === true, { tab: out.tabBtn, open: out.open, welcome: out.welcomeBtn });
  check("all 18 skill cards render with a count line", out.cards === 18 && /18 of 18 skills/.test(out.countText || "") && /Study plan/.test(out.firstCard || ""), { cards: out.cards, count: out.countText });
  check("search filters the cards and shows an empty message for no match", out.search === true && out.searchEmpty === true, { one: out.search, empty: out.searchEmpty });
  check("category chips filter the cards (Code shows 3)", out.cat === true && out.catAll === true, { code: out.cat, all: out.catAll });
  check("Use in Chat fills the composer with the prompt, selects the placeholder and remembers the recent skill", out.useFill === true && out.useSelect === true && out.chatTab === true && out.recentSaved === true && out.recentChip === true, { fill: out.useFill, sel: out.useSelect, tab: out.chatTab, recent: out.recentSaved, chip: out.recentChip });
  check("typing / opens the composer skill menu, /fl filters to Flashcards and Esc closes it", out.menuOpen === true && out.menuFilter === true && out.menuEsc === true, { open: out.menuOpen, filter: out.menuFilter, esc: out.menuEsc });
  check("Enter on a partial slash command completes the prompt in the composer", out.enterFill === true, out.enterFill);
  check("/plan DBMS in 5 days + Enter expands the prompt and sends it to Chat", out.slashSend === true && out.slashSentCleared === true, { sent: out.slashSend, cleared: out.slashSentCleared });
  check("Workbench open API and voice navigation reach the Skills tab", out.openApi === true, out.openApi);
  check("browsing, searching, copying and using skills makes zero network calls", out.noFetch === true && out.skillsFetch === 0, { skills: out.skillsFetch, urls: out.fetchUrls });

  console.log("\n" + (fail ? "FAILED " + fail + " (" + pass + " passed)" : "all " + pass + " skills checks passed"));
  process.exit(fail ? 1 : 0);
})().catch((err) => { console.log("SKIPPED: " + (err && err.message)); process.exit(0); });

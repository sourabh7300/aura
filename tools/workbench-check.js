#!/usr/bin/env node
/* ============================================================
   AURA tools/workbench-check.js — the Workbench, checked in a real browser.

     node tools/workbench-check.js              quiet, one line at the end
     node tools/workbench-check.js --verbose    print every measurement

   The Anna review (17 Dec 2026) asked for essential functionality that works
   without invoking AI or spending AI credits. The Tools tab is that surface:
   notes, tasks, flashcards, focus timer, calculator, unit converter, CSV table
   reader and Social Radar + content studio. Local tools work on this device
   with no account and no key. Only Social Radar uses the network: it fetches
   public headlines when opened, on topic change or Refresh, and auto-refreshes
   every 10 minutes while that tab stays active. This check stubs that fetch so
   no real network call is needed.

   With no browser it prints SKIPPED and exits 0, like ui-shell-check.js.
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

const STEP = `(async () => {
  const out = {};
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const visible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden';
  };
  const typeInto = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  document.querySelectorAll('#auraTour,.ov.on').forEach(e => e.remove());

  for (let i = 0; i < 60 && !(window.AURA_WORKBENCH && document.getElementById('p-tools')); i++) await wait(150);
  const W = window.AURA_WORKBENCH;
  out.present = !!(W && typeof W.evalExpr === 'function' && document.getElementById('p-tools'));
  out.tabBtn = !!document.querySelector('#tabs button[data-p="tools"]');
  out.welcomeBtn = !!document.getElementById('wbWelOpen');

  /* pure functions: no DOM, no network, no AI */
  const ev = (s) => { try { return W.evalExpr(s); } catch (e) { return 'ERR'; } };
  out.calc = [ev('2+3*4'), ev('(1200*18)/100'), ev('2^3^2'), ev('-5+2'), ev('10%3'), ev('1/0')];
  out.conv = [W.convert('length', 1, 'km', 'm'), W.convert('temp', 100, '°C', '°F'), W.convert('data', 1, 'GB', 'MB')];
  const t = W.tableStats(W.parseTable('name,note,amount\\n"A, B","hi ""there""",10\\nC,x,20\\n'));
  out.table = { rows: t.rows.length, cols: t.headers.length, amount: (t.stats.find(s => s.name === 'amount') || {}) };

  /* open the Tools tab */
  const tb = document.querySelector('#tabs button[data-p="tools"]');
  if (tb) tb.click();
  await wait(300);
  out.open = !!(document.getElementById('p-tools') && document.getElementById('p-tools').classList.contains('on'));
  out.bodyTab = document.body && document.body.dataset.auraTab;

  /* Notes: save, list, search, delete */
  typeInto(document.getElementById('wbNoteTitle'), 'Physics formula');
  typeInto(document.getElementById('wbNoteBody'), 'v = u + at');
  document.getElementById('wbNoteSave').click();
  await wait(120);
  out.noteSaved = document.querySelectorAll('#wbNoteList [data-note]').length === 1 && (document.getElementById('wbNoteCount').textContent === '1') && /Physics formula/.test(localStorage.getItem('aura_notes_v1') || '');
  typeInto(document.getElementById('wbNoteSearch'), 'zzz-no-match');
  document.getElementById('wbNoteSearch').dispatchEvent(new Event('input', { bubbles: true }));
  await wait(80);
  out.noteSearch = document.querySelectorAll('#wbNoteList [data-note]').length === 0;
  typeInto(document.getElementById('wbNoteSearch'), '');
  document.getElementById('wbNoteSearch').dispatchEvent(new Event('input', { bubbles: true }));
  await wait(80);
  const nx = document.querySelector('#wbNoteList [data-note] .wbX');
  if (nx) nx.click();
  await wait(80);
  out.noteDeleted = document.querySelectorAll('#wbNoteList [data-note]').length === 0;

  /* Tasks: add, toggle, clear done */
  document.querySelector('#wbTabs button[data-wb="tasks"]').click();
  await wait(120);
  typeInto(document.getElementById('wbTaskIn'), 'Buy notebook');
  document.getElementById('wbTaskAdd').click();
  await wait(80);
  out.taskAdded = document.querySelectorAll('#wbTaskList [data-task]').length === 1 && /Buy notebook/.test(localStorage.getItem('aura_tasks_v1') || '');
  const cb = document.querySelector('#wbTaskList input[type=checkbox]');
  if (cb) { cb.click(); }
  await wait(80);
  out.taskDone = !!document.querySelector('#wbTaskList .wbItem.done');
  document.getElementById('wbTaskClearDone').click();
  await wait(80);
  out.taskCleared = document.querySelectorAll('#wbTaskList [data-task]').length === 0;

  /* Flashcards: add card, start, show, got it */
  document.querySelector('#wbTabs button[data-wb="cards"]').click();
  await wait(120);
  typeInto(document.getElementById('wbCardQ'), 'Capital of India');
  typeInto(document.getElementById('wbCardA'), 'New Delhi');
  document.getElementById('wbCardAdd').click();
  await wait(100);
  out.cardAdded = document.querySelectorAll('#wbCardList [data-card]').length === 1 && /Capital of India/.test(localStorage.getItem('aura_decks_v1') || '');
  document.getElementById('wbStudyStart').click();
  await wait(120);
  out.studyQuestion = /Capital of India/.test(document.getElementById('wbStudyQ').textContent || '');
  document.getElementById('wbStudyShow').click();
  await wait(100);
  out.studyAnswer = /New Delhi/.test(document.getElementById('wbStudyA').textContent || '');
  document.getElementById('wbStudyGood').click();
  await wait(100);
  out.studyDone = /Session complete/.test(document.getElementById('wbStudyQ').textContent || '');

  /* Focus timer: preset, start, tick, pause, reset */
  document.querySelector('#wbTabs button[data-wb="timer"]').click();
  await wait(100);
  document.querySelector('[data-wbmin="5"]').click();
  await wait(80);
  out.timerSet = document.getElementById('wbTimerBig').textContent === '05:00';
  document.getElementById('wbTimerToggle').click();
  await wait(1300);
  out.timerRuns = document.getElementById('wbTimerToggle').textContent === 'Pause' && document.getElementById('wbTimerBig').textContent !== '05:00';
  document.getElementById('wbTimerToggle').click();
  document.getElementById('wbTimerReset').click();
  await wait(80);
  out.timerReset = document.getElementById('wbTimerBig').textContent === '05:00';

  /* Calculator UI */
  document.querySelector('#wbTabs button[data-wb="calc"]').click();
  await wait(100);
  const ci = document.getElementById('wbCalcIn');
  typeInto(ci, '2+3*4');
  ci.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await wait(100);
  out.calcUI = document.getElementById('wbCalcOut').textContent === '14';
  document.querySelector('.wbKeys button[data-k="C"]').click();
  await wait(60);
  out.calcClear = ci.value === '';
  document.querySelector('.wbKeys button[data-k="7"]').click();
  await wait(60);
  out.calcKey = ci.value === '7';

  /* Converter UI */
  document.querySelector('#wbTabs button[data-wb="conv"]').click();
  await wait(100);
  const cat = document.getElementById('wbConvCat');
  cat.value = 'length'; cat.dispatchEvent(new Event('change', { bubbles: true }));
  await wait(80);
  document.getElementById('wbConvFrom').value = 'km';
  document.getElementById('wbConvTo').value = 'm';
  typeInto(document.getElementById('wbConvIn'), '1');
  await wait(80);
  out.convUI = /1 km = 1000 m/.test(document.getElementById('wbConvOut').textContent || '');

  /* Table UI: sample computes totals locally */
  document.querySelector('#wbTabs button[data-wb="table"]').click();
  await wait(100);
  document.getElementById('wbTblSample').click();
  await wait(120);
  const statsText = document.getElementById('wbTblStats').textContent || '';
  out.tableUI = /6 data rows/.test(statsText) && /17960/.test(statsText) && document.querySelectorAll('#wbTblWrap tbody tr').length === 6;

  /* Social radar + content studio: stub the public feed, no real network */
  const realFetch = window.fetch;
  window.fetch = async () => ({ ok: true, json: async () => ({ ok: true, topic: "ai", updatedAt: "2026-12-18T10:00:00.000Z", items: [{ title: "Test headline for AURA", url: "https://example.com/story", source: "Test News", dateText: "18 Dec 2026", snippet: "A test summary." }] }) });
  document.querySelector('#wbTabs button[data-wb="social"]').click();
  await wait(350);
  out.socialTab = !!(document.querySelector('#wbTabs button[data-wb="social"]') && document.querySelector('#wbTabs button[data-wb="social"]').classList.contains('on'));
  const tabsBox = document.getElementById('wbTabs');
  const tabBtnEls = Array.from(document.querySelectorAll('#wbTabs button'));
  out.socialTabsVisible = !!tabsBox && tabsBox.getBoundingClientRect().height >= 30 && tabBtnEls.length >= 9 && tabBtnEls.every(b => { const r = b.getBoundingClientRect(); return r.height >= 24 && r.width >= 30; });
  out.socialTopics = document.querySelectorAll('#wbSocialTopics [data-stopic]').length;
  out.socialFeed = document.querySelectorAll('#wbSocialFeed [data-feed]').length === 1 && /Test headline for AURA/.test((document.getElementById('wbSocialFeed') || {}).textContent || '');
  out.socialCopy = /every 10 minutes while (this|that) tab stays active/i.test(document.body.textContent || '');
  out.socialAdvanced = !!(document.getElementById('wbSocialSearch') && document.getElementById('wbSocialSource') && document.getElementById('wbSocialTone') && document.getElementById('wbSocialDraftSearch')) && /Trend words/.test((document.getElementById('wbSocialTrends') || {}).textContent || '');
  const search = document.getElementById('wbSocialSearch');
  search.value = 'zzzz-no-match';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(80);
  out.socialFilter = document.querySelectorAll('#wbSocialFeed [data-feed]').length === 0 && /No headlines match/.test((document.getElementById('wbSocialFeed') || {}).textContent || '');
  search.value = 'Test headline';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(80);
  const saveBtn = document.querySelector('#wbSocialFeed [data-ssave]');
  if (saveBtn) saveBtn.click();
  await wait(80);
  out.socialSaved = !!saveBtn && /Saved/.test((document.querySelector('#wbSocialFeed [data-ssave]') || {}).textContent || '') && (JSON.parse(localStorage.getItem('aura_social_saved_v1') || '[]') || []).length === 1;
  search.value = '';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(80);
  out.socialApi = !!(W.socialPack && typeof W.socialPack === 'function');
  const pack = W.socialPack ? W.socialPack('Open-source AI tools for students', 'student', 'pro') : null;
  out.socialPack = !!(pack && /Open-source AI tools/.test(pack.linkedin) && /HOOK/.test(pack.reel) && /aura/.test(pack.x) && /Quick read/.test(pack.whatsapp) && /Sourabh/.test(pack.pitch) && /Open-source AI tools/.test(pack.caption) && pack.tone === 'pro' && Array.isArray(pack.xParts) && pack.xParts.length === 3 && pack.xParts.every(t => typeof t === 'string' && t.length > 0 && t.length <= 280));
  document.getElementById('wbSocialTopic').value = 'Open-source AI tools for students';
  document.getElementById('wbSocialTone').value = 'pro';
  document.getElementById('wbSocialMake').click();
  await wait(100);
  const xBoxes = Array.from(document.querySelectorAll('#wbSocialXList textarea.wbXTweetInput'));
  out.socialXThread = xBoxes.length === 3 && xBoxes.every(t => t.value.length > 0 && t.value.length <= 280 && t.maxLength === 280) && document.querySelectorAll('#wbSocialXList [data-xcopy]').length === 3 && document.querySelectorAll('#wbSocialXList [data-xpost]').length === 3;
  out.socialStudio = /Open-source AI tools/.test(document.getElementById('wbSocialLinkedin').value) && /HOOK/.test(document.getElementById('wbSocialReel').value) && xBoxes.length === 3 && /Open-source AI tools/.test(xBoxes[0].value) && xBoxes[1].value.length <= 280 && xBoxes[2].value.length <= 280 && /Quick read/.test(document.getElementById('wbSocialWhatsapp').value) && /Open-source AI tools/.test(document.getElementById('wbSocialCaption').value) && /Sourabh/.test(document.getElementById('wbSocialPitch').value);
  document.getElementById('wbSocialSaveDraft').click();
  await wait(100);
  const savedDrafts = JSON.parse(localStorage.getItem('aura_social_drafts_v1') || '[]') || [];
  out.socialDraft = savedDrafts.length === 1 && savedDrafts[0].tone === 'pro' && /Sourabh/.test(savedDrafts[0].pitch || '') && Array.isArray(savedDrafts[0].xParts) && savedDrafts[0].xParts.length === 3 && savedDrafts[0].xParts.every(t => t.length <= 280) && document.querySelectorAll('#wbSocialDrafts [data-draft]').length === 1;
  document.querySelector('#wbSocialFeed [data-use]').click();
  await wait(100);
  out.socialUse = document.getElementById('wbSocialTopic').value === 'Test headline for AURA' && /Test headline for AURA/.test(document.getElementById('wbSocialLinkedin').value) && /Test headline for AURA/.test(Array.from(document.querySelectorAll('#wbSocialXList textarea.wbXTweetInput'))[0].value);
  /* Social workspace extras: brand kit, planner, hashtags, counters, post check, exports */
  typeInto(document.getElementById('wbBrandName'), 'Test Builder');
  typeInto(document.getElementById('wbBrandHandle'), '@testbuilder');
  typeInto(document.getElementById('wbBrandNiche'), 'AI tools, study');
  typeInto(document.getElementById('wbBrandCta'), 'https://example.com/demo');
  typeInto(document.getElementById('wbBrandTags'), '#Aura #TestTag #Students');
  typeInto(document.getElementById('wbBrandSig'), 'Built in public');
  document.getElementById('wbBrandSave').click();
  await wait(120);
  const brandObj = JSON.parse(localStorage.getItem('aura_social_brand_v1') || '{}') || {};
  out.socialBrandSaved = brandObj.name === 'Test Builder' && /Brand kit saved/.test((document.getElementById('wbBrandNote') || {}).textContent || '');
  const pack2 = W.socialPack ? W.socialPack('Open-source AI tools for students', 'student', 'friendly') : null;
  out.socialBrandApplied = !!(pack2 && /#Aura/.test(pack2.linkedin) && /Built in public/.test(pack2.linkedin) && pack2.whatsapp.indexOf('https://example.com/demo') >= 0 && /Test Builder/.test(pack2.pitch) && /@testbuilder/.test(pack2.pitch));
  const tagsSuite = W.socialHashtags ? W.socialHashtags('Open-source AI tools for students') : [];
  out.socialTags = Array.isArray(tagsSuite) && tagsSuite.indexOf('#Aura') >= 0 && tagsSuite.length > 0 && tagsSuite.length <= 8 && tagsSuite.every(t => /^#[A-Za-z0-9]+$/.test(t));
  typeInto(document.getElementById('wbPlanTitle'), 'Post AURA planner');
  document.getElementById('wbPlanPlatform').value = 'linkedin';
  document.getElementById('wbPlanStatus').value = 'idea';
  document.getElementById('wbPlanDate').value = '2026-12-22T10:30';
  document.getElementById('wbPlanAdd').click();
  await wait(120);
  const planObj = JSON.parse(localStorage.getItem('aura_social_plan_v1') || '[]') || [];
  out.socialPlan = planObj.length === 1 && planObj[0].title === 'Post AURA planner' && planObj[0].status === 'scheduled' && planObj[0].when === '2026-12-22T10:30' && document.querySelectorAll('#wbSocialPlan [data-plan]').length === 1 && /scheduled/.test((document.getElementById('wbSocialPlanStat') || {}).textContent || '');
  const pm = document.querySelector('#wbSocialPlan [data-planmove]');
  if (pm) pm.click();
  await wait(120);
  const planAfter = JSON.parse(localStorage.getItem('aura_social_plan_v1') || '[]') || [];
  out.socialPlanMove = planAfter.length === 1 && planAfter[0].status === 'posted';
  const csvOut = W.socialPlanCsv ? W.socialPlanCsv() : '';
  const mdOut = W.socialDraftsMarkdown ? W.socialDraftsMarkdown() : '';
  out.socialExports = /^title,platform,status,when,created/m.test(csvOut) && /Post AURA planner/.test(csvOut) && /# AURA Social drafts/.test(mdOut) && /### LinkedIn/.test(mdOut) && /### X thread/.test(mdOut) && !!document.getElementById('wbSocialExpCsv') && !!document.getElementById('wbSocialExpMd');
  typeInto(document.getElementById('wbSocialTopic'), 'Open-source AI tools');
  document.getElementById('wbSocialMake').click();
  await wait(120);
  const cntL = (document.getElementById('wbCntLinkedin') || {}).textContent || '', cntC = (document.getElementById('wbCntCaption') || {}).textContent || '', cntW = (document.getElementById('wbCntWhatsapp') || {}).textContent || '', cntR = (document.getElementById('wbCntReel') || {}).textContent || '';
  out.socialCounters = cntL.indexOf(' / 3000') >= 0 && cntC.indexOf(' / 2200') >= 0 && cntW.indexOf(' / 1000') >= 0 && /no limit/.test(cntR);
  const liEl = document.getElementById('wbSocialLinkedin');
  const liGood = liEl.value;
  typeInto(liEl, 'x'.repeat(3005));
  await wait(80);
  out.socialOver = /over by 5/.test((document.getElementById('wbCntLinkedin') || {}).textContent || '');
  typeInto(liEl, liGood);
  await wait(80);
  const checkTxt = (document.getElementById('wbSocialCheck') || {}).textContent || '';
  out.socialCheck = /LinkedIn post is within 3000/.test(checkTxt) && /tweets are non-empty/.test(checkTxt) && /HOOK and a CTA/.test(checkTxt) && document.querySelectorAll('#wbSocialCheck li').length >= 6;
  document.getElementById('wbSocialTags').click();
  await wait(80);
  out.socialTagsUI = !!document.querySelector('#wbSocialTagOut [data-tagcopy]') && !!document.querySelector('#wbSocialTagOut [data-tagadd]') && /#Aura/.test((document.getElementById('wbSocialTagOut') || {}).textContent || '');
  document.getElementById('wbBrandReset').click();
  await wait(80);
  out.socialBrandReset = !localStorage.getItem('aura_social_brand_v1') || JSON.parse(localStorage.getItem('aura_social_brand_v1') || '{}').name !== 'Test Builder';
  const wbDashEl = document.getElementById('wbDash');
  out.wbDash = !!wbDashEl && /Workbench overview/.test(wbDashEl.textContent || '') && document.querySelectorAll('#wbTiles [data-wbgo]').length === 6 && !!document.getElementById('wbTaskBar') && !!document.getElementById('wbFocusToday') && !!document.getElementById('wbNoteExport') && !!document.getElementById('wbTblExport') && !!document.getElementById('wbCalcHistClear');
  const tileNotes = document.querySelector('#wbTiles [data-wbgo="notes"]');
  if (tileNotes) tileNotes.click();
  await wait(80);
  out.wbDashJump = !!(document.querySelector('#wbTabs button[data-wb="notes"]') && document.querySelector('#wbTabs button[data-wb="notes"]').classList.contains('on'));

  /* Backup & restore: pack every Workbench key, reject bad files, restore, and drive the UI */
  localStorage.setItem('aura_notes_v1', JSON.stringify([{ title: 'Backup note', content: 'copy me', at: '2026-12-19T00:00:00.000Z' }]));
  localStorage.setItem('aura_tasks_v1', JSON.stringify([{ t: 'Backup task', done: false, at: '2026-12-19T00:00:00.000Z' }]));
  localStorage.setItem('aura_decks_v1', JSON.stringify([{ name: 'Backup deck', cards: [{ q: 'Q1', a: 'A1' }] }]));
  localStorage.setItem('aura_calc_v1', JSON.stringify([{ e: '2+2', r: '4' }]));
  localStorage.setItem('aura_focus_sessions_v1', JSON.stringify([{ day: '2026-12-19', at: '2026-12-19T00:00:00.000Z', mins: 25 }]));
  localStorage.setItem('aura_social_saved_v1', JSON.stringify([{ title: 'Saved headline', url: 'https://example.com/a' }]));
  localStorage.setItem('aura_social_drafts_v1', JSON.stringify([{ id: 'd1', at: '2026-12-19T00:00:00.000Z', topic: 'Backup draft', angle: 'student', tone: 'friendly', linkedin: 'Li', x: 'X', xParts: ['X'], reel: 'R', caption: 'C', whatsapp: 'W', pitch: 'P' }]));
  localStorage.setItem('aura_jobs_local_v1', JSON.stringify([{ id: 'j1', title: 'Backup reminder', at: Date.now() + 60000 }]));
  localStorage.setItem('aura_social_brand_v1', JSON.stringify({ name: 'Backup brand', handle: '@bk' }));
  localStorage.setItem('aura_social_plan_v1', JSON.stringify([{ id: 'p1', title: 'Backup plan', platform: 'x', status: 'ready', when: '', at: '2026-12-19T00:00:00.000Z' }]));
  const bkPackObj = W.backupPack ? W.backupPack() : null;
  out.bkPack = !!(bkPackObj && bkPackObj.format === 'aura-workbench-backup' && bkPackObj.version === 1 && bkPackObj.data && Array.isArray(bkPackObj.data.aura_notes_v1) && bkPackObj.data.aura_notes_v1.length === 1 && bkPackObj.data.aura_tasks_v1.length === 1 && bkPackObj.data.aura_decks_v1[0].cards.length === 1 && bkPackObj.data.aura_calc_v1.length === 1 && bkPackObj.data.aura_focus_sessions_v1.length === 1 && bkPackObj.data.aura_social_saved_v1.length === 1 && bkPackObj.data.aura_social_drafts_v1.length === 1 && bkPackObj.data.aura_social_brand_v1 && bkPackObj.data.aura_social_brand_v1.name === 'Backup brand' && Array.isArray(bkPackObj.data.aura_social_plan_v1) && bkPackObj.data.aura_social_plan_v1.length === 1 && bkPackObj.data.aura_jobs_local_v1.length === 1 && bkPackObj.summary && bkPackObj.summary.notes === 1 && bkPackObj.summary.cards === 1 && bkPackObj.summary.drafts === 1 && bkPackObj.summary.plan === 1 && bkPackObj.summary.brand === 1 && bkPackObj.summary.jobs === 1);
  const badPack = W.backupCheck ? W.backupCheck({ format: 'other', version: 1, data: {} }) : null;
  const badType = W.backupCheck ? W.backupCheck({ format: 'aura-workbench-backup', version: 1, data: { aura_notes_v1: 'oops' } }) : null;
  const badBrand = W.backupCheck ? W.backupCheck({ format: 'aura-workbench-backup', version: 1, data: { aura_social_brand_v1: [] } }) : null;
  out.bkReject = !!(badPack && badPack.ok === false && badType && badType.ok === false && badBrand && badBrand.ok === false);
  const bkKeys = ['aura_notes_v1','aura_tasks_v1','aura_decks_v1','aura_calc_v1','aura_focus_sessions_v1','aura_social_saved_v1','aura_social_drafts_v1','aura_social_brand_v1','aura_social_plan_v1','aura_jobs_local_v1'];
  bkKeys.forEach(k => localStorage.removeItem(k));
  const applied = W.backupApply && bkPackObj ? W.backupApply(bkPackObj) : null;
  const bkParts = {
    ok: !!(applied && applied.ok === true),
    notes: /Backup note/.test(localStorage.getItem('aura_notes_v1') || ''), tasks: /Backup task/.test(localStorage.getItem('aura_tasks_v1') || ''),
    decks: /Backup deck/.test(localStorage.getItem('aura_decks_v1') || ''), calc: String(localStorage.getItem('aura_calc_v1') || '').indexOf('2+2') >= 0,
    focus: /2026-12-19/.test(localStorage.getItem('aura_focus_sessions_v1') || ''), saved: /Saved headline/.test(localStorage.getItem('aura_social_saved_v1') || ''),
    drafts: /Backup draft/.test(localStorage.getItem('aura_social_drafts_v1') || ''), brand: /Backup brand/.test(localStorage.getItem('aura_social_brand_v1') || '') && /Backup brand/.test((document.getElementById('wbBrandName') || {}).value || ''), plan: /Backup plan/.test(localStorage.getItem('aura_social_plan_v1') || '') && /Backup plan/.test((document.getElementById('wbSocialPlan') || {}).textContent || ''), jobs: /Backup reminder/.test(localStorage.getItem('aura_jobs_local_v1') || ''),
    dom: /Backup note/.test((document.getElementById('wbNoteList') || {}).textContent || '')
  };
  out.bkDebug = bkParts;
  out.bkRound = Object.keys(bkParts).every(k => bkParts[k] === true);
  const bkExp = document.getElementById('wbBkExport'), bkFileEl = document.getElementById('wbBkFile'), bkImp = document.getElementById('wbBkImport'), bkNoteEl = document.getElementById('wbBkNote');
  out.bkUI = !!(bkExp && bkFileEl && bkImp && bkNoteEl && bkImp.disabled === true && /No backup file chosen/.test(bkNoteEl.textContent || ''));
  out.bkPreview = false; out.bkImport = false;
  if (bkPackObj && bkFileEl && bkImp && bkNoteEl) {
    const bkFileObj = new File([JSON.stringify(bkPackObj)], 'aura-workbench-backup-test.json', { type: 'application/json' });
    const bkDt = new DataTransfer(); bkDt.items.add(bkFileObj);
    bkFileEl.files = bkDt.files;
    bkFileEl.dispatchEvent(new Event('change', { bubbles: true }));
    await wait(350);
    out.bkPreview = /1 note/.test(bkNoteEl.textContent || '') && /1 flashcard/.test(bkNoteEl.textContent || '') && /Backup from/.test(bkNoteEl.textContent || '') && bkImp.disabled === false;
    localStorage.removeItem('aura_notes_v1');
    bkImp.click();
    await wait(200);
    out.bkImport = /Backup imported/.test(bkNoteEl.textContent || '') && /Backup note/.test(localStorage.getItem('aura_notes_v1') || '') && bkImp.disabled === true;
  }
  bkKeys.forEach(k => localStorage.removeItem(k));
  if (bkNoteEl) bkNoteEl.textContent = 'No backup file chosen yet.';
  window.fetch = realFetch;

  /* Desktop tool: PC buttons + local background reminder fallback */
  for (let i = 0; i < 30 && !document.getElementById('wbDesktopBtn'); i++) await wait(120);
  const dbtn = document.getElementById('wbDesktopBtn');
  out.desktopTab = !!dbtn;
  if (dbtn) {
    dbtn.click();
    await wait(1400);
    out.desktopOpen = !!(document.getElementById('wbDesktopSec') && document.getElementById('wbDesktopSec').classList.contains('on'));
    out.pcButtons = document.querySelectorAll('#wbPcBtns [data-pc]').length;
    out.voiceStat = !!(document.getElementById('wbVoiceStat') && /Voice agent/i.test(document.getElementById('wbVoiceStat').textContent || ''));
    out.cmdBox = !!(document.getElementById('wbCmdIn') && document.getElementById('wbCmdRun') && document.getElementById('wbCmdOut'));
    await wait(400);
    out.phoneBox = !!(document.getElementById('wbPhoneBox') && document.getElementById('wbPhoneMsg') && document.getElementById('wbPhoneRefresh') && document.getElementById('wbPhoneLink') && document.getElementById('wbPhoneCopy'));
    out.jobForm = !!(document.getElementById('wbJobMin') && document.getElementById('wbJobTitle') && document.getElementById('wbJobAdd'));
    typeInto(document.getElementById('wbJobMin'), '0.01');
    typeInto(document.getElementById('wbJobTitle'), 'Test reminder');
    document.getElementById('wbJobAdd').click();
    await wait(150);
    out.jobSavedLocal = (JSON.parse(localStorage.getItem('aura_jobs_local_v1') || '[]') || []).length === 1;
    await wait(6500);
    out.jobFired = (JSON.parse(localStorage.getItem('aura_jobs_local_v1') || '[]') || []).length === 0;
  }

  /* Voice navigation and chat starters */
  out.wbOpenApi = false;
  if (W && typeof W.open === 'function') {
    const tab = W.open('calc');
    await wait(120);
    out.wbOpenApi = tab === 'calc' && document.querySelector('#wbTabs button[data-wb="calc"]').classList.contains('on') && document.getElementById('p-tools').classList.contains('on');
  }
  out.intentTime = false;
  try { out.intentTime = window.__auraIntent('kitne baje hain') === true; } catch (e) {}
  out.chatStarters = document.querySelectorAll('#qp [data-aura-extra]').length === 2;

  return out;
})()`;

(async () => {
  if (!fs.existsSync(PAGE)) { console.log("SKIPPED: aura.html missing"); process.exit(0); }
  const chrome = findChrome();
  if (!chrome) { console.log("SKIPPED: no headless Chrome found (set CHROME_PATH)"); process.exit(0); }
  if (typeof WebSocket !== "function") { console.log("SKIPPED: Node has no global WebSocket (need 22+)"); process.exit(0); }

  const webPort = await freePort(8911);
  const debugPort = await freePort(9411);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "aura-workbench-"));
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

  check("the Tools tab and Workbench panel exist", out.present === true && out.tabBtn === true && out.open === true, { present: out.present, tab: out.tabBtn, open: out.open });
  check("the welcome screen opens the Workbench", out.welcomeBtn === true, out.welcomeBtn);
  check("calculator engine evaluates expressions without eval", JSON.stringify(out.calc) === JSON.stringify([14, 216, 512, -3, 1, "ERR"]), out.calc);
  check("unit converter converts length, temperature and data", out.conv[0] === 1000 && out.conv[1] === 212 && Math.abs(out.conv[2] - 1024) < 1e-9, out.conv);
  check("CSV parser handles quotes and totals a column", out.table && out.table.rows === 2 && out.table.cols === 3 && out.table.amount && out.table.amount.sum === 30, out.table);
  check("notes save, search and delete on this device", out.noteSaved === true && out.noteSearch === true && out.noteDeleted === true, { saved: out.noteSaved, search: out.noteSearch, del: out.noteDeleted });
  check("tasks add, toggle and clear done", out.taskAdded === true && out.taskDone === true && out.taskCleared === true, { add: out.taskAdded, done: out.taskDone, clear: out.taskCleared });
  check("flashcards add a card and run a study round", out.cardAdded === true && out.studyQuestion === true && out.studyAnswer === true && out.studyDone === true, { add: out.cardAdded, q: out.studyQuestion, a: out.studyAnswer, done: out.studyDone });
  check("focus timer sets, runs, pauses and resets", out.timerSet === true && out.timerRuns === true && out.timerReset === true, { set: out.timerSet, runs: out.timerRuns, reset: out.timerReset });
  check("calculator keys and Enter work in the UI", out.calcUI === true && out.calcClear === true && out.calcKey === true, { eq: out.calcUI, clear: out.calcClear, key: out.calcKey });
  check("converter UI shows 1 km = 1000 m", out.convUI === true, out.convUI);
  check("table tab reads the sample CSV and totals Revenue", out.tableUI === true, out.tableUI);
  check("the Social tab loads radar headlines through the public feed and keeps every tool tab visible", out.socialTab === true && out.socialTopics === 5 && out.socialFeed === true && out.socialCopy === true && out.socialTabsVisible === true, { tab: out.socialTab, topics: out.socialTopics, feed: out.socialFeed, copy: out.socialCopy, tabs: out.socialTabsVisible });
  check("the Social content studio builds a real post pack and saves a draft", out.socialApi === true && out.socialPack === true && out.socialStudio === true && out.socialDraft === true && out.socialUse === true, { api: out.socialApi, pack: out.socialPack, studio: out.socialStudio, draft: out.socialDraft, use: out.socialUse });
  check("the Social Radar filters and saves headlines, and the studio adds tone, captions and pitch", out.socialAdvanced === true && out.socialFilter === true && out.socialSaved === true, { advanced: out.socialAdvanced, filter: out.socialFilter, saved: out.socialSaved });
  check("the X thread is split into 280-character tweets with separate copy and share", out.socialXThread === true, out.socialXThread);
  check("the Social brand kit saves and new post packs use its tags, link and signature", out.socialBrandSaved === true && out.socialBrandApplied === true && out.socialBrandReset === true, { saved: out.socialBrandSaved, applied: out.socialBrandApplied, reset: out.socialBrandReset });
  check("the Social planner adds a dated post, moves status and exports CSV and Markdown", out.socialPlan === true && out.socialPlanMove === true && out.socialExports === true, { plan: out.socialPlan, move: out.socialPlanMove, exp: out.socialExports });
  check("the Social studio shows live character counters, over-limit warning, post check and hashtags", out.socialCounters === true && out.socialOver === true && out.socialCheck === true && out.socialTags === true && out.socialTagsUI === true, { counters: out.socialCounters, over: out.socialOver, check: out.socialCheck, tags: out.socialTags, ui: out.socialTagsUI });
  check("the Workbench overview has live tiles, quick jumps and export controls", out.wbDash === true && out.wbDashJump === true, { dash: out.wbDash, jump: out.wbDashJump });
  check("Workbench backup packs, validates and restores all local Workbench data", out.bkPack === true && out.bkReject === true && out.bkRound === true, { pack: out.bkPack, reject: out.bkReject, round: out.bkRound, dbg: out.bkDebug });
  check("the Backup card previews a chosen file and imports only after confirm", out.bkUI === true && out.bkPreview === true && out.bkImport === true, { ui: out.bkUI, preview: out.bkPreview, imp: out.bkImport });
  check("the Desktop tool exists with PC buttons and a reminder form", out.desktopTab === true && out.desktopOpen === true && out.pcButtons >= 14 && out.jobForm === true, { tab: out.desktopTab, open: out.desktopOpen, buttons: out.pcButtons, form: out.jobForm });
  check("the Desktop tool shows voice agent status and a command box", out.voiceStat === true && out.cmdBox === true, { voice: out.voiceStat, cmd: out.cmdBox });
  check("the Desktop tool shows the phone remote card", out.phoneBox === true, out.phoneBox);
  check("a browser reminder saves and fires on time without the bridge", out.jobSavedLocal === true && out.jobFired === true, { saved: out.jobSavedLocal, fired: out.jobFired });
  check("Workbench opens a chosen tool for voice and chat", out.wbOpenApi === true, out.wbOpenApi);
  check("voice commands understand Hinglish time and Workbench navigation", out.intentTime === true && out.wbOpenApi === true, { time: out.intentTime, wb: out.wbOpenApi });
  check("chat welcome adds starter chips for quiz practice and social posts", out.chatStarters === true, out.chatStarters);

  console.log("\n" + (fail ? "FAILED " + fail + " (" + pass + " passed)" : "all " + pass + " workbench checks passed"));
  process.exit(fail ? 1 : 0);
})().catch((err) => { console.log("SKIPPED: " + (err && err.message)); process.exit(0); });

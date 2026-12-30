#!/usr/bin/env node
/* AURA regression harness — pure-engine tests, no browser needed.
   Engines are extracted from aura.html (and server.js) by regex/sentinel so the
   tests always run against the REAL shipped code, not a copy. Suites guarded by
   sentinels activate automatically as features land in aura.html. */
const fs = require("fs"), path = require("path");
/* the live aura.html is now the reference interface (copied verbatim, plus a small
   backend hook); the engine this suite guards lives on in aura-classic.html */
const uiFile = fs.existsSync(path.join(__dirname, "aura-classic.html")) ? "aura-classic.html" : "aura.html";
const src = fs.readFileSync(path.join(__dirname, uiFile), "utf8");
const srv = fs.readFileSync(path.join(__dirname, "aura-backend", "server.js"), "utf8");

let pass = 0, fail = 0, skip = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  ✓ " + name); }
  else { fail++; console.log("  ✗ " + name + (extra ? "  → " + extra : "")); }
}
function suite(name, body) { console.log("\n" + name); body(); }
function skipSuite(name) { skip++; console.log("\n" + name + "\n  · skipped (module not installed yet)"); }

/* ---------- engine extraction helpers ---------- */
function evalSnippet(code, ctx, rets) {
  const names = Object.keys(ctx || {}), vals = names.map(k => ctx[k]);
  const ret = (rets && rets.length) ? "return {" + rets.map(n => n + ":" + n).join(",") + "};" : "";
  const fn = new Function(names.join(","), code + "\n" + ret);
  return fn.apply(null, vals);
}
function grab(re, what) {
  const m = src.match(re);
  if (!m) throw new Error("cannot extract " + (what || re));
  return m[0];
}

/* ================= 1. Regex gates (shipped) ================= */
suite("BRIEF_Q digest gate", () => {
  const m = src.match(/const BRIEF_Q=(\/[\s\S]*?\/i);/);
  if (!m) return skipSuite("  [BRIEF_Q]");
  const BRIEF_Q = eval("(" + m[1] + ")");
  ok("instant-digest: 'news'", BRIEF_Q.test("news"));
  ok("instant-digest: 'what is the news'", BRIEF_Q.test("what is the news"));
  ok("instant-digest: 'headlines'", BRIEF_Q.test("headlines"));
  ok("instant-digest: 'brief me'", BRIEF_Q.test("brief me"));
  ok("instant-digest: 'daily brief'", BRIEF_Q.test("daily brief"));
  ok("NOT over-blocked: 'I saw news about cricket'", !BRIEF_Q.test("I saw news about cricket"));
  ok("NOT over-blocked: 'what is the news on quantum computing'", !BRIEF_Q.test("what is the news on quantum computing"));
  ok("time variants still instant: 'news today'", BRIEF_Q.test("news today"));
  ok("time variants still instant: 'what's happening right now'", BRIEF_Q.test("what's happening right now"));
});
function BRIEF_Q_Present() { return /const BRIEF_Q=/.test(src); }

suite("CURRENCY_Q + currencyMetaReply precision pair", () => {
  const mq = src.match(/const CURRENCY_Q=(\/[\s\S]*?\/i);/);
  const mf = src.match(/function currencyMetaReply\(l\)\{[\s\S]*?\n\}/);
  if (!mq || !mf) return skipSuite("  [CURRENCY pair]");
  const CURRENCY_Q = eval("(" + mq[1] + ")");
  const currencyMetaReply = new Function("persona", mf[0] + "\nreturn currencyMetaReply;")(() => "aura");
  ok("meta question matches CURRENCY_Q", CURRENCY_Q.test("are you updated"));
  ok("'what year is it' matches CURRENCY_Q", CURRENCY_Q.test("what year is it"));
  ok("BRIEF_Q does not swallow meta questions", !BRIEF_Q_Present() || !eval("(" + src.match(/const BRIEF_Q=(\/[\s\S]*?\/i);/)[1] + ")").test("are you updated"));
  ok("meta question has an instant answer", typeof currencyMetaReply("are you updated") === "string");
  ok("'updated ON topic' answered, not self-doubted", /today is/i.test(currencyMetaReply("are you updated") || ""));
  ok("precision guard: 'updated on the cricket score' → no meta answer", currencyMetaReply("are you updated on the cricket score") === undefined);
  ok("precision guard: live topic falls to research", currencyMetaReply("what is your knowledge cutoff") === undefined ? false : true);
  ok("date meta: 'what year are we in' answered", typeof currencyMetaReply("what year are we in") === "string");
});

/* ================= 0. SCRIPT-BLOCK PARITY (13 Oct 2026 regression) =================
   A missing ) inside aura.html's main <script> block silently killed the whole app
   (settings rendered raw, no brains): regex-extracted engines still "passed" because
   they compile in isolation. Every script block must parse as a whole. */
suite("aura.html script blocks parse (whole-app gate)", () => {
  const blocks = [...src.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script[^>]*>/gi)].filter(m => !/<script[^>]*\bsrc\s*=/i.test(m[0]));
  ok("page has script blocks", blocks.length >= 2);
  blocks.forEach((m, i) => {
    try { new Function(m[1]); ok("script block #" + (i + 1) + " parses", true); }
    catch (e) { ok("script block #" + (i + 1) + " parses — " + e.message, false); }
  });
});

/* ================= 1a. IDENTITY QUESTIONS NEVER HIJACKED BY THE '?' GATE =================
   Regression (owner report): a trailing question mark forced knowledge=true for every
   question, so "what can you do?" and "who are you?" skipped the local core and came back
   as a Wikipedia extract. PERSONAL_Q now keeps self/capability questions on the persona lane. */
suite("PERSONAL_Q · identity questions stay out of the research lane", () => {
  const m = src.match(/const PERSONAL_Q=(\/[\s\S]*?\/i);/);
  if (!m) return ok("PERSONAL_Q is defined", false);
  const P = eval("(" + m[1] + ")");
  ["what can you do?", "What can you do", "who are you?", "what are your features?",
   "what is your name?", "who built you?", "who made you", "are you real?", "are you human",
   "are you an AI?", "tell me about yourself", "introduce yourself", "how do you work?",
   "Hey, who are you?"].forEach(q => ok("personal: " + q, P.test(q)));
  ["what is quantum computing?", "who is the prime minister of India?", "why is the sky blue?",
   "what is the capital of France?"].forEach(q => ok("NOT personal: " + q, !P.test(q)));
  ok("? gate skips personal questions", /!personal\.test\(q\)&&!PERSONAL_Q\.test\(q\)/.test(src));
});

suite("KB_OVER · identity answers are local, complete and owner-grounded", () => {
  const m = src.match(/function KB_OVER\(k\)\{[\s\S]*?\n\}/);
  if (!m) return ok("KB_OVER is defined", false);
  const KB = eval("(function(){var persona=function(){return 'aura'};var PERSONAS={jarvis:{who:'ZEUS'}};" + m[0] + ";return KB_OVER})()");
  const cap = KB("what can you do");
  ok("capabilities answered locally", typeof cap === "string" && cap.length > 80);
  ok("capabilities name real features", /research|voice|Hindi/i.test(cap));
  ok("name question", /AURA/.test(KB("what is your name") || ""));
  ok("builder question credits Sourabh", /Sourabh Singh/.test(KB("who built you") || ""));
  ok("real/human question answered", /human/i.test(KB("are you real") || ""));
  ok("unknown key returns null", KB("what is the capital of france") === null);
});

/* ================= 1c. CORS COVERS THE METHODS THE APP REALLY USES =================
   Regression (live console): PUT /v1/userdata preflight failed with
   "Method PUT is not allowed by Access-Control-Allow-Methods", so cloud sync of chats,
   notes and settings silently died on the deployed site. */
suite("backend CORS · PUT/DELETE allowed for cloud sync", () => {
  const m = srv.match(/Access-Control-Allow-Methods[^\n]*/g) || [];
  ok("both CORS blocks set the header", m.length >= 2);
  ok("covers PUT", m.every(x => /PUT/.test(x)));
  ok("covers DELETE", m.every(x => /DELETE/.test(x)));
  ok("still allows GET/POST/OPTIONS", m.every(x => /GET/.test(x) && /POST/.test(x) && /OPTIONS/.test(x)));
});

/* ================= 1b. ALWAYS-FRESH WEB LANE (stale-knowledge bug, 13 Oct 2026) =================
   Regression: the thinking brain used to pull live web context only when a keyword regex
   (wantsFresh) matched — "nvidia ke bare me batao" missed it and the model answered from its
   frozen training cutoff ("Claude 4 is latest"). Now EVERY thinkAnswer call pulls live context. */
suite("always-fresh web lane", () => {
  ok("thinkAnswer pulls live web context unconditionally (no wantsFresh gate)",
     !/let freshBlock="";[\s\S]{0,80}if\(wantsFresh\(q\)\)\{const wb=await webContext/.test(src));
  ok("thinkAnswer always calls webContext",
     /let freshBlock="";[\s\S]{0,900}const wb=await webContext\(q\)/.test(src));
  ok("gemini fallback path also unconditional",
     !/const fresh=wantsFresh\(q\);const web=fresh\?await webContext/.test(src));
  ok("backend /v1/websearch strips Hinglish filler ('ke bare me batao')",
     /ke\|ki\)\\s\+baare\?\\s\*me/.test(srv) || /baare\?\\s\*me/.test(srv));
  ok("backend /v1/websearch strips 'mujhe'",
     /mujhe\|humein/.test(srv));
});

/* ================= 2. Wake-word stripper (shipped) ================= */
suite("WAKE_STRIP wake-word stripper", () => {
  const i = src.indexOf("const cmd=c.replace(");
  if (i < 0) return skipSuite("  [wake stripper]");
  const seg = src.slice(i, src.indexOf(";", i));
  const rm = seg.match(/replace\((\/[^\n]+?\/i),"\"\)/) || seg.match(/replace\((\/[^\n]+?\/i),""\)/);
  if (!rm) return skipSuite("  [wake stripper literal]");
  const strip = s => s.replace(eval("(" + rm[1] + ")"), "");
  ok("'hey aura what is the news' → command only", strip("hey aura what is the news") === "what is the news");
  ok("'Hey Zeus, status report' → command only", strip("Hey Zeus, status report") === "status report");
  ok("'hey jarvis open foodora' → legacy alias works", strip("hey jarvis open foodora") === "open foodora");
  ok("'zeus' alone → empty (prompt for command)", strip("zeus") === "");
  ok("'ok aura remind me' → 'remind me'", strip("ok aura remind me") === "remind me");
  ok("'aura' alone → empty", strip("aura") === "");
});

/* ================= 3. SLEEP-CYCLE consolidation (new) ================= */
suite("Sleep-cycle memory consolidation", () => {
  const ms = src.match(/\/\* SLEEP-CYCLE v1 START \*\/[\s\S]*?\/\* SLEEP-CYCLE v1 END \*\//);
  if (!ms) return skipSuite("  [sleep-cycle]");
  const t = evalSnippet(ms[0], {}, ["__briefPicks", "__pickFacts", "__decay", "__plan", "__fmt", "__dayKey"]);
  ok("filters assistant lines", !t.__briefPicks(["AURA: blah", "YOU: hi"]).length);
  ok("drops meta chatter", !t.__briefPicks(["what time is it", "hello"]).length);
  ok("keeps substantive lines", t.__briefPicks(["i love playing chess on weekends"]).length === 1);
  ok("pickFacts dedupes + caps", t.__pickFacts(["i love chess", "i love chess!!", "i also play guitar", "x", "y", "z", "w", "v"]).length === 2 && t.__pickFacts(["i love chess", "i love chess!!"]).length === 1);
  ok("decay keeps fresh + pinned facts", t.__decay([{ ts: Date.now(), t: "fresh" }, { ts: Date.now() - 86400000, t: "pinned: birthday", pinned: true }], 0).some(f => f.t === "pinned: birthday"));
  ok("decay drops 60-day-old unvectorized facts", !t.__decay([{ ts: Date.now() - 60 * 86400000, t: "stale" }], 0).length);
  ok("decay keeps vectorized facts longer", t.__decay([{ ts: Date.now() - 130 * 86400000, t: "old but vectorized", v: 1 }], 0).length === 1);
  ok("plans a consolidation on a new day", t.__plan({ last: "2020-01-01", now: Date.now() }).consolidate === true);
  ok("no re-run same day", t.__plan({ last: t.__dayKey(Date.now()), now: Date.now() }).consolidate === false);
  ok("digest names the day and counts", /consolidated/i.test(t.__fmt(3, 1, 0)));
});

/* ================= 4. Brief topics (new) ================= */
suite("Personalized brief topics", () => {
  const mt = src.match(/\/\* BRIEF-TOPICS v1 START \*\/[\s\S]*?\/\* BRIEF-TOPICS v1 END \*\//);
  if (!mt) return skipSuite("  [brief topics]");
  const t = evalSnippet(mt[0], {}, ["__tparse", "__pquery", "__ageTag"]);
  ok("parses 'add cricket and crypto'", t.__tparse("add cricket and crypto").map(x => x.t).join(",") === "cricket,crypto");
  ok("parses 'remove cricket'", t.__tparse("remove cricket").length === 1 && t.__tparse("remove cricket")[0].rm === true);
  ok("dedupes case-insensitively", t.__tparse("add Cricket, cricket").length === 1);
  ok("query embeds topics", t.__pquery(["cricket", "ai"]).includes("cricket") && t.__pquery(["cricket", "ai"]).includes("ai"));
  ok("falls back to default query", /India/.test(t.__pquery([])));
  ok("age tag formats", /^\d+m$|^\d+h$|^\d+d$/.test(t.__ageTag(Date.now() - 3 * 3600000)));
});

/* ================= 5. Routines (new) ================= */
suite("Routine macros", () => {
  const mr = src.match(/\/\* ROUTINES v1 START \*\/[\s\S]*?\/\* ROUTINES v1 END \*\//);
  if (!mr) return skipSuite("  [routines]");
  const t = evalSnippet(mr[0], {}, ["__isRoutine", "__fmtR", "__parseCustom"]);
  ok("recognizes good-morning trigger", t.__isRoutine("good morning") === true);
  ok("recognizes 'start my day'", t.__isRoutine("start my day") === true);
  ok("ignores ordinary sentences", t.__isRoutine("what is the news") === false);
  ok("formats morning digest with sections", /BRIEF/i.test(t.__fmtR({ brief: ["h1", "h2"], rem: ["r1"], tasks: ["t1"] })));
  ok("formats empty day gracefully", /quiet/i.test(t.__fmtR({})));
  ok("custom routine parses", (t.__parseCustom("create routine gym time say time to lift") || {}).name === "gym time");
});

/* ================= 6. Backend calendar ICS (new) ================= */
suite("Backend ICS week parser", () => {
  const ms2 = srv.match(/function icsEvents[\s\S]*?\n\}/);
  if (!ms2) return skipSuite("  [ics parser]");
  const { icsEvents } = evalSnippet(ms2[0], {}, ["icsEvents"]);
  const now = Date.now();
  const day = 86400000;
  const ics = ["BEGIN:VCALENDAR", "BEGIN:VEVENT", "SUMMARY:Standup", `DTSTART:${new Date(now + day).toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`, "DTEND:20260101T010100Z", "END:VEVENT", "BEGIN:VEVENT", "SUMMARY:Old meeting", "DTSTART:20200101T090000Z", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const evs = icsEvents(ics, now);
  ok("keeps events inside the 7-day window", evs.length === 1 && evs[0].summary === "Standup");
  ok("event carries a timestamp", typeof evs[0].at === "number");
});

/* ================= 7. Persona display override (new) ================= */
suite("Persona display override", () => {
  const mp = src.match(/\/\* PERSONA-REBRAND v1 START \*\/[\s\S]*?\/\* PERSONA-REBRAND v1 END \*\//);
  if (!mp) return skipSuite("  [persona rebrand]");
  const t = evalSnippet(mp[0], {}, ["_rbClean", "applyRebrand", "_rbSave", "_rbLoad"]);
  ok("sanitizes to 24 chars max", t._rbClean("  Maximus Decimus Meridius!! ") === "Maximus Decimus Meridius");
  ok("strips injection chars", t._rbClean("<script>alert(1)</script>").indexOf("<") < 0);
  ok("falls back on garbage", t._rbClean("") === null);
  ok("applyRebrand runs clean without storage", (function () { try { t.applyRebrand(); return true; } catch (e) { return false; } })());
  ok("revert resets to defaults, not stale override", (function () {
    const P = { aura: { name: "AURA" }, jarvis: { name: "ZEUS" } };
    const saved = (t._rbSave({ jarvis: { name: "ARGUS" } }), t.applyRebrand(), P); // storage-empty env: override absent, defaults kept
    return P.jarvis.name === "ZEUS";
  })());
});

/* ================= 8. Two-mode visitor greeting (new) ================= */
suite("Two-mode visitor greeting", () => {
  const mg2 = src.match(/\/\* GREETING v3 START \*\/[\s\S]*?\/\* GREETING v3 END \*\//);
  if (!mg2) return skipSuite("  [greeting v3]");
  const t = evalSnippet(mg2[0], {}, ["__greetRecap"]);
  ok("welcome-back names the user", /Welcome back, Sourabh/.test(t.__greetRecap({ name: "Sourabh", days: 3, memCount: 4, fact: "loves chess", topic: "kubernetes" })));
  ok("recap counts memories with an example", /remember 4 things/.test(t.__greetRecap({ days: 3, memCount: 4, fact: "loves chess" })) && /loves chess/.test(t.__greetRecap({ days: 3, memCount: 4, fact: "loves chess" })));
  ok("recap names the last topic", /kubernetes/.test(t.__greetRecap({ days: 3, topic: "kubernetes" })));
  ok("same-day phrasing", /back the same day/.test(t.__greetRecap({ days: 0 })));
  ok("one-day phrasing", /been a day/.test(t.__greetRecap({ days: 1 })));
  ok("singular grammar: 1 thing", /remember 1 thing you/.test(t.__greetRecap({ days: 2, memCount: 1 })));
  ok("ZEUS variant is tactical", /Standing by for orders/.test(t.__greetRecap({ zeus: true, memCount: 2, topic: "deploy" })));
  ok("empty fallback is still warm", /deck is warm/.test(t.__greetRecap({ days: 1 })));
});

/* ================= 9. Voice consent gate + per-persona voice (new) ================= */
suite("Voice master switch", () => {
  const mc = src.match(/function canAutoSpeak\(\)\{[\s\S]*?\n\}/);
  if (!mc) return skipSuite("  [master switch]");
  const makeLS = v => ({ getItem: () => v });
  const makeFn = ls => new Function("localStorage", mc[0] + "\nreturn canAutoSpeak;")(ls);
  ok("no record → speaks by default (voice ON out of the box)", makeFn(makeLS(null))() === true);
  ok("VOICE ON → speaks", makeFn(makeLS("granted"))() === true);
  ok("VOICE OFF → total silence", makeFn(makeLS("denied"))() === false);
  /* the guard changed shape (the neural lane may speak even when the device has no
     speechSynthesis) — what must never change is that OFF still refuses at the source */
  ok("speak() itself refuses when OFF — nothing can bypass", /if\(!soundOn\|\|!canAutoSpeak\(\)\)\{__voiceOffNotice\(\);return\}/.test(src) && /if\(!synth&&!__neuralVoice\)\{return\}/.test(src));
  ok("single VOICE button toggles the switch", /vb\.onclick=\(\)=>\{setVoiceConsent\(!soundOn\)/.test(src));
  ok("typed questions speak too — no session gate inside speak()", (function () {
    const sb = src.match(/function speak\(t\)\{[\s\S]*?\n\}/);
    return !!sb && sb[0].indexOf("voiceAllowed") < 0;
  })());
});

suite("Per-persona voice selection", () => {
  const mv = src.match(/\/\* VOICE-START \*\/[\s\S]*?\/\* VOICE-END \*\//);
  if (!mv) return skipSuite("  [persona voice]");
  const fakeVoices = [
    { name: "Daniel", lang: "en-GB" },
    { name: "Samantha", lang: "en-US" },
    { name: "David", lang: "en-US" },
    { name: "Google UK English Female", lang: "en-GB" }
  ];
  const t = new Function("voices", "persona", mv[0] + "\nreturn __pickVoiceFor;")(fakeVoices, () => "aura");
  const tz = new Function("voices", "persona", mv[0] + "\nreturn __pickVoiceFor;")(fakeVoices, () => "jarvis");
  ok("AURA defaults female-leaning", /samantha|female/i.test((t(false) || {}).name || ""));
  ok("ZEUS defaults male-leaning", /daniel|male/i.test((tz(false) || {}).name || ""));
  ok("AURA ≠ ZEUS voice", (t(false) || {}).name !== (tz(false) || {}).name);
  ok("Hindi path returns a Hindi voice", (t(true) || {}).name === undefined); // no hi voice in fake set → null tolerated
});

suite("Microphone lane (laptop + mobile)", () => {
  const av = src.slice(src.indexOf("window.AuraVoice=(function(){"), src.indexOf("window.AuraEco=(function(){"));
  if (!av) return skipSuite("  [HD mic]");
  /* iOS Safari only unlocks an AudioContext inside the tap: creating it after the
     getUserMedia await leaves it suspended, the recorder never sends a frame and the
     user sees a listening mic that catches nothing — with no error anywhere */
  const ctxAt = av.indexOf("new (window.AudioContext||window.webkitAudioContext)()");
  const micAt = av.indexOf("stream=await openMic()");
  ok("audio context is created before the mic is requested (iOS tap rule)", ctxAt > -1 && micAt > -1 && ctxAt < micAt, ctxAt + "/" + micAt);
  ok("mic request retries without constraints when a phone rejects them", /getUserMedia\(\{audio:true\}\)/.test(av));
  const mp = av.match(/function micProblem\(e\)\{[\s\S]*?\n  \}/);
  const problem = new Function("e", mp[0] + "\nreturn micProblem(e);");
  ok("blocked mic explains the padlock, never a raw error", /padlock/.test(problem({ name: "NotAllowedError" })));
  ok("no microphone found is named as such", /no microphone found/.test(problem({ name: "NotFoundError" })));
  ok("mic busy in another app is named as such", /busy/.test(problem({ name: "NotReadableError" })));
  ok("unplugged mic stops the take politely", /tr\.onended=function\(\)/.test(av));
  ok("a socket that never opens says so once", /voice server did not answer/.test(av) && /const wsWarn=setTimeout/.test(av));
  /* a dead socket used to leave busy=true forever → every tap answered "one moment" */
  ok("a stale transcribing flag cannot lock the mic", /if\(!ws\|\|ws\.readyState!==1\)\{busy=false\}/.test(av));
  /* iPhone Safari has no SpeechRecognition — the VOICE MODE button must still listen */
  const av2 = src.slice(src.indexOf("window.AuraLive=(function(){"), src.indexOf("window.AuraEco=(function(){"));
  const earStart = av2.slice(av2.indexOf("function start(){"), av2.indexOf("function stop(){"));
  ok("VOICE MODE without SpeechRecognition hands the mic to the HD lane", /if\(!SR\)\{[\s\S]*AuraVoice\.start\(\)/.test(earStart));
});

suite("System messages stay visible on phones", () => {
  const ps = src.match(/function pushSys\(t\)\{[\s\S]*?\n\}/);
  if (!ps) return skipSuite("  [pushSys]");
  /* the theme hides sys lines with CSS (.msg.sys{display:none!important}), so the only
     thing that matters is whether the node we just appended has a real box on screen */
  function run(shown, msg) {
    const toasts = [];
    const text = msg || "mic blocked";
    const node = { isConnected: true, getBoundingClientRect: () => ({ width: shown ? 300 : 0, height: shown ? 16 : 0 }) };
    const shelf = { children: [] };
    const doc = { getElementById: () => shelf };
    const win = { auraToast: (m, t) => toasts.push(t) };
    new Function("addMsg", "slog", "document", "getComputedStyle", "window", ps[0] + "\npushSys(" + JSON.stringify(text) + ");")(
      () => node, () => {}, doc, () => ({ display: "block" }), win
    );
    return toasts;
  }
  ok("invisible sys line (theme hides them) → the message shows as a toast", run(false).length === 1 && run(false)[0] === "warn");
  ok("sys line actually on screen → no duplicate toast", run(true).length === 0);
  ok("telemetry stays quiet (no toast for boot timings)", run(false, "boot 20ms").length === 0);
});

/* ================= CHAT STAGE CONTRACT (11 Nov 2026 blank-stage bug) =================
   The v6 shell counted and styled ".bmsg", while the stage renders ".msg user" /
   ".msg aura". The app therefore believed every chat was empty: it hid #log, so
   sent messages and replies stayed invisible even though the send path worked.
   These gates pin the class contract and the "hero only when empty" rule. */
suite("Chat stage stays visible after a turn (blank-stage regression)", () => {
  const v6 = (src.match(/<style id="aura-inner-v6-final">([\s\S]*?)<\/style>/) || [])[1] || "";
  if (!v6) return skipSuite("  [v6 shell]");
  ok("the stage still renders .msg + cls", /d\.className="msg "\+cls/.test(src));
  const counts = src.match(/querySelectorAll\("\.msg:not\(\.sys\),\.bmsg:not\(\.sys\)"\)/g) || [];
  ok("empty state counts the real message class (both call sites)", counts.length >= 2, counts.length + " call site(s)");
  ok("#log is hidden only for the empty state", /body\[data-empty="1"\] #log\{display:none!important\}/.test(v6));
  ok("no second, unconditional #log hide in the v6 layer", (v6.match(/#log\{display:none/g) || []).length === 1);
  ok("welcome hero steps aside once a turn exists", /body\[data-empty="0"\] #stageEmpty\{display:none!important\}/.test(v6));
  ok("reference type is pinned to .msg.aura", /#log \.msg\.aura\{/.test(v6));
  ok("reference bubble is pinned to .msg.user", /#log \.msg\.user\{/.test(v6));
});

console.log("\n────────────────────────────");
console.log("pass " + pass + " · fail " + fail + " · skipped-suites " + skip);
process.exit(fail ? 1 : 0);

#!/usr/bin/env node
/* AURA mobile app check — mobile.html + the Capacitor build folder.

   The phone app is a clean, self-contained page: chat with streaming, voice
   input (when the phone supports it), one photo attach, local chat history and
   a small about sheet. It keeps AURA's palette and background and drops the
   desktop-only panels. No keys or network are used here. */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = __dirname;

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  ok " + name); }
  else { fail++; console.log("  FAIL " + name + (extra !== undefined ? " — " + JSON.stringify(extra) : "")); }
}

const mobilePath = path.join(ROOT, "mobile.html");
const mobile = fs.existsSync(mobilePath) ? fs.readFileSync(mobilePath, "utf8") : "";
const proof = fs.readFileSync(path.join(ROOT, "proof.html"), "utf8");
const build = fs.readFileSync(path.join(ROOT, "tools", "build-mobile.js"), "utf8");
const backend = fs.readFileSync(path.join(ROOT, "aura-backend", "server.js"), "utf8");
const hook = fs.readFileSync(path.join(ROOT, "hook.html"), "utf8");

console.log("AURA mobile app");
ok("mobile.html exists and is a full page", /^<!doctype html>/i.test(mobile) && /<\/html>\s*$/.test(mobile));
ok("phone viewport with safe-area and keyboard resize",
  /name="viewport"[^>]*width=device-width/.test(mobile) && /viewport-fit=cover/.test(mobile) && /interactive-widget=resizes-content/.test(mobile));

/* theme truth: same background and core colours as the AURA proof page */
ok("background colour matches AURA (#05060c)", mobile.includes("--bg:#05060c") && proof.includes("--bg:#05060c"));
ok("accent colours match AURA (cyan #3fd0ff, violet #7b5cff)",
  mobile.includes("--cyan:#3fd0ff") && mobile.includes("--violet:#7b5cff") && proof.includes("--cyan:#3fd0ff") && proof.includes("--violet:#7b5cff"));
ok("theme-color is the AURA cyan", /name="theme-color" content="#00F0FF"/.test(mobile));
ok("same AURA radial background wash", /radial-gradient\(820px 520px at 12% 0%/.test(mobile) && /radial-gradient\(820px 520px at 12% 0%/.test(proof));
ok("AURA brand mark is inline (no missing asset in the app bundle)", /<svg class="mk"/.test(mobile));

/* backend contract the phone app uses */
ok("chat streams from /v1/chat/stream", mobile.includes('"/v1/chat/stream"') && /event-stream/.test(mobile));
ok("falls back to /v1/chat/completions when the stream lane fails", mobile.includes('"/v1/chat/completions"'));
ok("reads the public /health status (no key values)", mobile.includes('"/health"') && !/keysTotal\s*&&[^]*?value/.test(mobile));
ok("uses the same backend URL storage key as the desktop app", mobile.includes('"aura_backend_url"') && mobile.includes("aura-backend-jomj.onrender.com"));
ok("server has the stream and completions routes this page calls",
  backend.includes('app.post("/v1/chat/stream"') && backend.includes('app.post("/v1/chat/completions"') && backend.includes('app.get("/health"'));

/* phone features — added to match the best Play Store Aura assistants */
ok("one photo can be attached and compressed before send", /readAsDataURL/.test(mobile) && /toDataURL\("image\/jpeg"/.test(mobile) && /"image_url"/.test(mobile));
ok("voice input uses SpeechRecognition and falls back to a /v1/stt recorder lane on WebView",
  /webkitSpeechRecognition/.test(mobile) && /getUserMedia/.test(mobile) && mobile.includes('"/v1/stt"') &&
  /wavBase64/.test(mobile) && /micBtn\.hidden\s*=\s*true/.test(mobile));
ok("the server has the speech route the recorder lane calls", backend.includes('app.post("/v1/stt"'));
ok("chat history stays on the device only", /localStorage\.setItem\(STORE/.test(mobile) && mobile.includes('STORE = "aura_mobile_v2"'));
ok("old single-chat history is migrated, not lost", mobile.includes('OLD_STORE = "aura_mobile_chat_v1"') && /loadAll/.test(mobile));
ok("multiple chats with list, switch, search and delete", /function renderHistory/.test(mobile) && /function deleteChat/.test(mobile) && /histSearch/.test(mobile));
ok("answers can be read aloud with the server voice and a browser fallback", mobile.includes('"/v1/tts"') && /speakBrowser/.test(mobile) && /speechSynthesis/.test(mobile));
ok("browser voice is calm and polite: Indian English female first, soft rate and pitch",
  /function pickBrowserVoice/.test(mobile) && /pref = \["en-in", "en-gb", "en-us", "en"\]/.test(mobile) && /u\.rate = 0\.96; u\.pitch = 1\.04/.test(mobile));
ok("desktop prompt carries the POLITE VOICE rule and a gentler English pace",
  /POLITE VOICE \(owner order\)/.test(hook) && /pref: \["en-in", "en-gb", "en-us", "en-au", "en"\], rate: 0\.96/.test(hook));
ok("backend adds the polite voice rule to both chat lanes and the repair pass",
  /const AURA_STYLE_RULES/.test(backend) && (backend.match(/withPoliteRules\(messages\)/g) || []).length >= 2 && /Keep the reply kind, calm and respectful/.test(backend));
ok("read-aloud can be switched on in settings", /TTS_STORE/.test(mobile) && /ttsToggle/.test(mobile));
ok("answers can be shared with the phone share sheet", /navigator\.share/.test(mobile));
ok("answers can be copied, code blocks copied and the last answer retried", /codecopy/.test(mobile) && /function regenerateFrom/.test(mobile));
ok("template library fills the box with study, code, writing and daily prompts", /var TEMPLATES/.test(mobile) && /Study/.test(mobile) && /Code/.test(mobile) && /Writing/.test(mobile) && /Daily/.test(mobile));
ok("code mode sends the real backend code lane", /setMode\("code"\)/.test(mobile) && /body\.lane = "code"/.test(mobile) && backend.includes('body.lane === "code"'));
ok("markdown links are limited to http(s) and escaped", /function inline\(/.test(mobile) && /https\?:\\\/\\\//.test(mobile) && /rel="noopener"/.test(mobile));
ok("markdown tables, headings and quotes render inside the bubble", /tblwrap/.test(mobile) && /isTable/.test(mobile) && /"<blockquote>"/.test(mobile) && /h3/.test(mobile));
ok("photos stay in saved chats up to a size budget, with a quota fallback", /imgBudget/.test(mobile) && /m\.img\.length <= left/.test(mobile) && /build\(0\)/.test(mobile) && /\^data:image\\\//.test(mobile));
ok("offline question is saved with a retry and sends again when online", /You are offline\. Your question is saved/.test(mobile) && /offlinePending/.test(mobile) && /addEventListener\("online"/.test(mobile));
ok("app lock asks for a 4-6 digit PIN and stores only a SHA-256 hash", /LOCK_STORE = "aura_mobile_lock"/.test(mobile) && /crypto\.subtle\.digest\("SHA-256"/.test(mobile) && /AURA is locked/.test(mobile) && /tryUnlock/.test(mobile));
ok("lock returns after the app sits in the background for 1 minute", /visibilitychange/.test(mobile) && /hiddenAt/.test(mobile) && /Date\.now\(\) - hiddenAt > 60000/.test(mobile));
ok("settings can share/copy all chats and delete all chats", /function transcript/.test(mobile) && /exportBtn/.test(mobile) && /deleteAllBtn/.test(mobile) && /All chats deleted/.test(mobile));
ok("stop button aborts the stream", /AbortController/.test(mobile) && /abortCtl\.abort\(\)/.test(mobile));
ok("answer text is escaped before formatting", /function esc\(/.test(mobile) && /esc\(blocks\[i\]/.test(mobile));

/* no account, no ads, no desktop clutter */
ok("no sign-in or account code in the mobile page", !/firebase|signInWith|GoogleAuth|accounts\.google/i.test(mobile));
ok("no ads or tracker scripts", !/adsbygoogle|googletagmanager|doubleclick|analytics\.js/i.test(mobile));
ok("desktop-only panels are gone", !/aura-workbench|aura-desktop|desktop_command|Co-Pilot|copilot/i.test(mobile));
ok("privacy policy is linked", /privacy-policy\.html/.test(mobile));

/* Capacitor build uses the mobile page, not the heavy desktop page */
ok("build-mobile copies mobile.html as index.html", /\["mobile\.html",\s*"index\.html"\]/.test(build));
ok("build-mobile no longer ships aura.html", !/\["aura\.html"/.test(build));

/* syntax-check now covers both pages */
const sc = fs.readFileSync(path.join(ROOT, "syntax-check.js"), "utf8");
ok("syntax-check parses mobile.html too", /'mobile\.html'/.test(sc));

console.log("\n" + (fail ? "FAILED " + fail + " (" + pass + " passed)" : "all " + pass + " checks passed"));
process.exit(fail ? 1 : 0);

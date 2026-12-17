#!/usr/bin/env node
/* ============================================================
   AURA tools/desktop-agent-check.js — the desktop bridge + voice parser.

   Starts aura_bridge.py on a free loopback port with a temp jobs file and asserts:
     · /health lists the PC and job actions, auth is required;
     · background jobs add, list and cancel, and bad inputs are refused;
     · open_app refuses anything outside the allowlist, open_url refuses non-http;
     · aura_voice.py --selftest maps real spoken sentences to the right action.

   Prints SKIPPED when Python is not installed.
   ============================================================ */
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, spawnSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findPython() {
  for (const cmd of process.platform === "win32" ? ["py", "python"] : ["python3", "python"]) {
    const args = cmd === "py" ? ["--version"] : ["--version"];
    const r = spawnSync(cmd, args, { encoding: "utf8" });
    if (r.status === 0) return cmd;
  }
  return "";
}

async function freePort(start) {
  const http = require("http");
  for (let p = start; p < start + 80; p++) {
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

async function main() {
  const py = findPython();
  if (!py) { console.log("SKIPPED: Python is not installed"); process.exit(0); }
  let pass = 0, fail = 0;
  const check = (name, ok, detail) => {
    if (ok) { pass++; console.log("  ok " + name); }
    else { fail++; console.log("  FAIL " + name + (detail !== undefined ? " — " + JSON.stringify(detail) : "")); }
  };

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aura-bridge-"));
  fs.writeFileSync(path.join(tmp, "hello.txt"), "hi");
  const jobsFile = path.join(tmp, "jobs.json");
  const port = await freePort(8791);
  const token = "test-token-" + Date.now();
  const base = "http://127.0.0.1:" + port;
  const child = spawn(py, [
    path.join(ROOT, "aura_bridge.py"), "--port", String(port), "--token", token, "--allow", tmp
  ], {
    cwd: ROOT, stdio: "ignore",
    env: { ...process.env, AURA_JOBS_FILE: jobsFile }
  });

  const post = async (op, args, tk) => {
    const r = await fetch(base + "/ghost", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Aura-Token": tk === undefined ? token : tk },
      body: JSON.stringify({ op, args: args || {} })
    });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };

  try {
    let health = null;
    for (let i = 0; i < 80 && !health; i++) {
      try {
        const r = await fetch(base + "/health");
        if (r.ok) health = await r.json();
      } catch (e) { /* still starting */ }
      if (!health) await sleep(200);
    }
    check("bridge starts on loopback and reports health", !!(health && health.ok === true && health.auth === "required"), health && health.auth);
    const ops = (health && health.ops) || [];
    check("health lists PC control and background job actions",
      ["open_app", "open_url", "media_control", "screenshot", "lock_screen", "add_job", "list_jobs", "cancel_job", "clipboard",
       "window_control", "close_app", "send_keys", "type_text", "set_volume", "system_power", "search_files", "desktop_command",
       "open_file", "list_dir", "remote_info"].every((o) => ops.includes(o)), ops);
    check("health reports the phone remote block", !!(health && health.remote && health.remote.enabled === false && health.remote.port === port), health && health.remote);
    check("health reports the voice agent as offline until the window runs", !!(health && health.voice && health.voice.online === false), health && health.voice);

    const noAuth = await post("list_jobs", {}, "wrong-token");
    check("a wrong token is refused (401)", noAuth.status === 401, noAuth.status);
    const unknown = await post("powershell", { cmd: "whoami" });
    check("an unknown op (generic shell) is refused", unknown.status === 400 && /unknown op/i.test(unknown.body.error || ""), unknown.body);

    const add = await post("add_job", { title: "call mom", kind: "notify", in_minutes: 10 });
    check("a background reminder is saved", add.status === 200 && add.body.ok === true && add.body.job && add.body.job.id && add.body.job.at > Date.now(), add.body.error);
    const list = await post("list_jobs", {});
    const found = ((list.body.jobs) || []).find((j) => j.id === (add.body.job && add.body.job.id));
    check("the reminder shows in list_jobs", !!found && found.title === "call mom", list.body.jobs);
    const cancel = await post("cancel_job", { id: found ? found.id : "" });
    const list2 = await post("list_jobs", {});
    check("the reminder cancels cleanly", cancel.body.removed === true && ((list2.body.jobs) || []).length === 0, cancel.body);

    const past = await post("add_job", { title: "old", at: Date.now() - 60000 });
    check("a reminder in the past is refused", past.status === 400 && /past/i.test(past.body.error || ""), past.body);
    const badUrlJob = await post("add_job", { title: "x", kind: "open_url", url: "file:///C:/Windows", in_minutes: 5 });
    check("a reminder cannot open a file:// url", badUrlJob.status === 400, badUrlJob.body);

    const badApp = await post("open_app", { app: "definitely-not-allowed" });
    check("open_app refuses an app not in the list or Start Menu", badApp.status === 400 && /not found or not allowed/i.test(badApp.body.error || ""), badApp.body);
    const badPower = await post("system_power", { mode: "shutdown" });
    check("system_power refuses shutdown without confirm: true", badPower.status === 400 && /confirm/i.test(badPower.body.error || ""), badPower.body);
    const badMode = await post("system_power", { mode: "format", confirm: true });
    check("system_power refuses an unknown mode", badMode.status === 400, badMode.body);
    const badClose = await post("close_app", { name: "notepad" });
    check("close_app refuses to close without confirm: true", badClose.status === 400 && /confirm/i.test(badClose.body.error || ""), badClose.body);
    const badWin = await post("window_control", { command: "rm -rf" });
    check("window_control refuses an unknown command", badWin.status === 400, badWin.body);
    const badKey = await post("send_keys", { key: "ctrl+shift+delete" });
    check("send_keys refuses a key outside the allowlist", badKey.status === 400 && /not allowed/i.test(badKey.body.error || ""), badKey.body);
    const badVol = await post("set_volume", { level: 150 });
    check("set_volume refuses a level outside 0-100", badVol.status === 400, badVol.body);
    const badSearch = await post("search_files", { query: "a" });
    check("search_files refuses a too-short query", badSearch.status === 400, badSearch.body);
    const badType = await post("type_text", { text: "" });
    check("type_text refuses empty text", badType.status === 400, badType.body);
    const noVoice = await post("desktop_command", { text: "system status" });
    check("desktop_command reports that the voice window is not running", noVoice.status === 400 && /Desktop window is not running/i.test(noVoice.body.error || ""), noVoice.body);
    const badFile = await post("open_file", { path: "C:/Windows/win.ini" });
    check("open_file refuses a path outside the allowed folders", badFile.status === 400 && /outside/i.test(badFile.body.error || ""), badFile.body);
    const missingFile = await post("open_file", { path: path.join(tmp, "nope.txt") });
    check("open_file refuses a missing file without launching anything", missingFile.status === 400 && /not found/i.test(missingFile.body.error || ""), missingFile.body);
    const badDir = await post("list_dir", { path: "C:/Windows" });
    check("list_dir refuses a folder outside the allowed folders", badDir.status === 400 && /outside/i.test(badDir.body.error || ""), badDir.body);
    const listed = await post("list_dir", { path: tmp });
    check("list_dir lists files in an allowed folder", listed.status === 200 && Array.isArray(listed.body.items) && listed.body.items.some((i) => i.name === "hello.txt"), listed.body.error);
    const remote = await post("remote_info", {});
    check("remote_info returns the phone link with the token for an authorised caller", remote.status === 200 && remote.body.token === token && String(remote.body.url).endsWith("/remote#t=" + token), remote.body.error);
    const remoteNoAuth = await post("remote_info", {}, "wrong-token");
    check("remote_info refuses a wrong token", remoteNoAuth.status === 401, remoteNoAuth.status);
    const remotePage = await fetch(base + "/remote");
    const remoteHtml = await remotePage.text();
    check("the phone remote page is served on /remote", remotePage.status === 200 && /text\/html/.test(remotePage.headers.get("content-type") || "") && /AURA Remote/.test(remoteHtml) && /\/ghost/.test(remoteHtml) && /desktop_command/.test(remoteHtml), remotePage.status);
    const badUrl = await post("open_url", { url: "javascript:alert(1)" });
    check("open_url refuses a javascript: url", badUrl.status === 400, badUrl.body);
    const badMedia = await post("media_control", { command: "format_disk" });
    check("media_control refuses an unknown command", badMedia.status === 400, badMedia.body);

    /* the voice command parser */
    const vt = spawnSync(py, [path.join(ROOT, "aura_voice.py"), "--selftest"], { cwd: ROOT, encoding: "utf8", timeout: 30000 });
    let sel = {};
    try { sel = JSON.parse(vt.stdout || "{}"); } catch (e) { sel = {}; }
    const parsed = Array.isArray(sel.commands) ? sel.commands : [];
    const wakes = Array.isArray(sel.wakes) ? sel.wakes : [];
    const by = (s) => parsed.find((p) => p.text === s) || { action: "", args: {}, say: "", confirm: false };
    const wk = (s) => wakes.find((p) => p.text === s) || { wake: false, rest: "" };
    check("voice parser runs without a microphone", vt.status === 0 && parsed.length >= 40 && wakes.length >= 5, { status: vt.status, n: parsed.length });
    check("voice: the wake word wakes only on 'Aura' / 'Jarvis', not on plain commands", wk("Aura open notepad").wake === true && wk("Aura open notepad").rest === "open notepad" && wk("Aura").wake === true && wk("jarvis take a screenshot").wake === true && wk("open notepad").wake === false, wakes);
    check("voice: dictation shapes 'Or at' / 'or a system status' count as the wake word", wk("Or at").wake === true && wk("Or at").rest === "" && wk("or a system status").wake === true && wk("or a system status").rest === "system status" && wk("or lightly in 1 minute to take a break").wake === true && wk("or lightly in 1 minute to take a break").rest === "lightly in 1 minute to take a break", wakes);
    check("voice: 'are lightly in 5 seconds to stretch' is heard as the wake word plus reminder", wk("are lightly in 5 seconds to stretch").wake === true && wk("are lightly in 5 seconds to stretch").rest === "lightly in 5 seconds to stretch", wk("are lightly in 5 seconds to stretch"));
    check("voice: doubled wake 'Or are lightly in 5 seconds to stretch' leaves the reminder", wk("Or are lightly in 5 seconds to stretch").wake === true && wk("Or are lightly in 5 seconds to stretch").rest === "lightly in 5 seconds to stretch", wk("Or are lightly in 5 seconds to stretch"));
    check("voice: background talk ('or something random', 'are you okay', 'or', 'the weather is nice today') never wakes Aura", wk("or something random").wake === false && wk("are you okay").wake === false && wk("or").wake === false && wk("are").wake === false && wk("the weather is nice today").wake === false && wk("can you pass the salt").wake === false, wakes);
    const cfgTest = spawnSync(py, ["-c", "import os,sys,json; os.environ['LOCALAPPDATA']=sys.argv[1]; import aura_voice as v; c=v.load_cfg(); print(json.dumps({'always_active': c['always_active'], 'cfg_version': c['cfg_version']}))", tmp], { cwd: ROOT, encoding: "utf8", timeout: 20000 });
    let cfgOut = {};
    try { cfgOut = JSON.parse((cfgTest.stdout || "").trim().split(/\r?\n/).pop() || "{}"); } catch (e) { cfgOut = {}; }
    check("voice: always-active is OFF by default and old configs migrate to OFF", cfgOut.always_active === false && cfgOut.cfg_version === 3, { out: cfgTest.stdout, err: cfgTest.stderr });
    const oldCfg = path.join(tmp, "oldcfg");
    fs.mkdirSync(path.join(oldCfg, "AURA"), { recursive: true });
    fs.writeFileSync(path.join(oldCfg, "AURA", "desktop.json"), JSON.stringify({ token: "abc", always_active: true, cfg_version: 2 }));
    const migTest = spawnSync(py, ["-c", "import os,sys,json; os.environ['LOCALAPPDATA']=sys.argv[1]; import aura_voice as v; c=v.load_cfg(); print(json.dumps({'always_active': c['always_active'], 'cfg_version': c['cfg_version'], 'token': c['token']}))", oldCfg], { cwd: ROOT, encoding: "utf8", timeout: 20000 });
    let migOut = {};
    try { migOut = JSON.parse((migTest.stdout || "").trim().split(/\r?\n/).pop() || "{}"); } catch (e) { migOut = {}; }
    check("voice: an old saved always_active:true config turns OFF and keeps its token", migOut.always_active === false && migOut.cfg_version === 3 && migOut.token === "abc", { out: migTest.stdout, err: migTest.stderr });
    check("voice: greetings and updates answer politely", /Hello boss/i.test(by("hello boss").say || "") && /Hello boss/i.test(by("hi aura").say || "") && /Good morning, boss/i.test(by("good morning").say || "") && /doing well, boss/i.test(by("how are you").say || "") && /welcome, boss/i.test(by("thank you").say || "") && /Aura, your desktop assistant/i.test(by("who are you").say || "") && /update, boss/i.test(by("what's new").say || ""), by("hello boss").say);
    check("voice: 'work update' checks the computer, 'stop listening' stands by", by("work update").action === "system_status" && /boss/i.test(by("work update").say || "") && by("stop listening").action === "deactivate" && /boss/i.test(by("stop listening").say || ""), by("work update"));
    check("voice: 'open notepad' opens the allowlisted app", by("open notepad").action === "open_app" && by("open notepad").args.app === "notepad", by("open notepad"));
    check("voice: Hinglish 'notepad kholo' opens the same app", by("notepad kholo").action === "open_app" && by("notepad kholo").args.app === "notepad", by("notepad kholo"));
    check("voice: dictation filler 'a open notepad' / 'i open notepad' still opens notepad", by("a open notepad").action === "open_app" && by("a open notepad").args.app === "notepad" && by("i open notepad").action === "open_app" && by("i open notepad").args.app === "notepad", by("i open notepad"));
    check("voice: 'Or I open notepad' is wake plus a real command", wk("Or I open notepad").wake === true && String(wk("Or I open notepad").rest).toLowerCase() === "i open notepad", wk("Or I open notepad"));
    check("voice: 'open spotify' asks for the app (Start Menu fallback)", by("open spotify").action === "open_app" && by("open spotify").args.app === "spotify", by("open spotify"));
    check("voice: 'open downloads' opens the real Downloads folder", by("open downloads").action === "open_folder" && /Downloads$/.test(by("open downloads").args.path || ""), by("open downloads"));
    check("voice: 'open youtube.com' opens an https url", by("open youtube.com").action === "open_url" && by("open youtube.com").args.url === "https://youtube.com", by("open youtube.com"));
    check("voice: media, screenshot and lock map to actions", by("volume up").action === "media_control" && by("take a screenshot").action === "screenshot" && by("lock computer").action === "lock_screen", parsed.length);
    check("voice: Hinglish volume, screenshot and lock work", by("volume badhao").action === "media_control" && by("volume badhao").args.command === "volume_up" && by("screenshot lo").action === "screenshot" && by("computer lock karo").action === "lock_screen", by("volume badhao"));
    check("voice: 'set volume to 30' sets the level", by("set volume to 30").action === "set_volume" && by("set volume to 30").args.level === 30, by("set volume to 30"));
    check("voice: 'system status' asks for a health check", by("system status").action === "system_status" && by("assistance status").action === "system_status", by("assistance status"));
    check("voice: 'copy hello world' sets the clipboard", by("copy hello world").action === "clipboard" && by("copy hello world").args.mode === "set" && by("copy hello world").args.text === "hello world", by("copy hello world"));
    check("voice: window control commands map to actions", by("show desktop").action === "window_control" && by("show desktop").args.command === "show_desktop" && by("switch window").args.command === "switch" && by("minimize all").args.command === "minimize_all" && by("close window").confirm === true && by("close window").args.command === "close", by("close window"));
    check("voice: typing and key presses map to actions", by("type hello world").action === "type_text" && by("type hello world").args.text === "hello world" && by("type karo namaste").args.text === "namaste" && by("press enter").action === "send_keys" && by("press enter").args.key === "enter" && by("press ctrl+c").args.key === "ctrl+c", by("type hello world"));
    check("voice: closing a named app asks for confirmation", by("close notepad").action === "close_app" && by("close notepad").confirm === true && by("close notepad").args.name === "notepad", by("close notepad"));
    check("voice: power commands need confirmation", by("shutdown computer").action === "system_power" && by("shutdown computer").args.mode === "shutdown" && by("shutdown computer").confirm === true && by("restart karo").args.mode === "restart" && by("restart karo").confirm === true && by("sleep").args.mode === "sleep" && by("sleep").confirm === true, by("shutdown computer"));
    check("voice: 'remind me in 10 minutes to call mom' sets a job", by("remind me in 10 minutes to call mom").action === "add_job" && by("remind me in 10 minutes to call mom").args.in_seconds === 600, by("remind me in 10 minutes to call mom"));
    check("voice: Hinglish reminder sets the same job", by("10 minute me yaad dilana call mom").action === "add_job" && by("10 minute me yaad dilana call mom").args.in_seconds === 600 && by("10 minute me yaad dilana call mom").args.title === "call mom", by("10 minute me yaad dilana call mom"));
    check("voice: dictation 'lightly in 1 minute to take a break' still sets the reminder", by("lightly in 1 minute to take a break").action === "add_job" && by("lightly in 1 minute to take a break").args.in_seconds === 60 && by("lightly in 1 minute to take a break").args.title === "take a break", by("lightly in 1 minute to take a break"));
    check("voice: a short reminder in seconds works ('lightly in 5 seconds to stretch')", by("lightly in 5 seconds to stretch").action === "add_job" && by("lightly in 5 seconds to stretch").args.in_seconds === 5 && by("lightly in 5 seconds to stretch").args.title === "stretch", by("lightly in 5 seconds to stretch"));
    check("voice: maths is solved locally", /96/.test(by("what is 12 * 8").say || "") && /30/.test(by("15% of 200").say || ""), { a: by("what is 12 * 8").say, b: by("15% of 200").say });
    check("voice: file search maps to search_files", by("search files for report").action === "search_files" && by("search files for report").args.query === "report" && by("file dhoondo budget").args.query === "budget", by("file dhoondo budget"));
    check("voice: 'note:' and web search map to actions", by("note: buy milk and eggs").action === "note" && by("search the web for qiskit tutorial").action === "open_url" && /google\.com\/search/.test(by("search the web for qiskit tutorial").args.url || ""), by("search the web for qiskit tutorial"));
    check("voice: 'what can you do' explains the commands", /open/i.test(by("what can you do").say || "") && by("what can you do").action === "none", by("what can you do"));
  } finally {
    try { child.kill(); } catch (e) {}
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  }

  console.log("\n" + (fail ? "FAILED " + fail + " (" + pass + " passed)" : "all " + pass + " desktop agent checks passed"));
  process.exit(fail ? 1 : 0);
}

main().catch((e) => { console.log("FAILED: " + (e && e.message)); process.exit(1); });

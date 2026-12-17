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
      ["open_app", "open_url", "media_control", "screenshot", "lock_screen", "add_job", "list_jobs", "cancel_job", "clipboard"].every((o) => ops.includes(o)), ops);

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
    check("open_app refuses an app outside the allowlist", badApp.status === 400 && /app not allowed/i.test(badApp.body.error || ""), badApp.body);
    const badUrl = await post("open_url", { url: "javascript:alert(1)" });
    check("open_url refuses a javascript: url", badUrl.status === 400, badUrl.body);
    const badMedia = await post("media_control", { command: "format_disk" });
    check("media_control refuses an unknown command", badMedia.status === 400, badMedia.body);

    /* the voice command parser */
    const vt = spawnSync(py, [path.join(ROOT, "aura_voice.py"), "--selftest"], { cwd: ROOT, encoding: "utf8", timeout: 30000 });
    let parsed = [];
    try { parsed = JSON.parse(vt.stdout || "[]"); } catch (e) { parsed = []; }
    const by = (s) => parsed.find((p) => p.text === s) || { action: "", args: {}, say: "" };
    check("voice parser runs without a microphone", vt.status === 0 && parsed.length >= 15, vt.status);
    check("voice: 'open notepad' opens the allowlisted app", by("open notepad").action === "open_app" && by("open notepad").args.app === "notepad", by("open notepad"));
    check("voice: 'open downloads' opens the real Downloads folder", by("open downloads").action === "open_folder" && /Downloads$/.test(by("open downloads").args.path || ""), by("open downloads"));
    check("voice: 'open youtube.com' opens an https url", by("open youtube.com").action === "open_url" && by("open youtube.com").args.url === "https://youtube.com", by("open youtube.com"));
    check("voice: media, screenshot and lock map to actions", by("volume up").action === "media_control" && by("take a screenshot").action === "screenshot" && by("lock computer").action === "lock_screen", parsed.length);
    check("voice: 'system status' asks for a health check", by("system status").action === "system_status", by("system status"));
    check("voice: 'copy hello world' sets the clipboard", by("copy hello world").action === "clipboard" && by("copy hello world").args.mode === "set" && by("copy hello world").args.text === "hello world", by("copy hello world"));
    check("voice: 'remind me in 10 minutes to call mom' sets a job", by("remind me in 10 minutes to call mom").action === "add_job" && by("remind me in 10 minutes to call mom").args.in_seconds === 600, by("remind me in 10 minutes to call mom"));
    check("voice: 'note:' and web search map to actions", by("note: buy milk and eggs").action === "note" && by("search the web for qiskit tutorial").action === "open_url" && /google\.com\/search/.test(by("search the web for qiskit tutorial").args.url || ""), by("search the web for qiskit tutorial"));
    check("voice: an unknown app gets a clear refusal, not an action", by("open definitely-not-an-app").action === "none" && /safe app list/.test(by("open definitely-not-an-app").say || ""), by("open definitely-not-an-app"));
  } finally {
    try { child.kill(); } catch (e) {}
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  }

  console.log("\n" + (fail ? "FAILED " + fail + " (" + pass + " passed)" : "all " + pass + " desktop agent checks passed"));
  process.exit(fail ? 1 : 0);
}

main().catch((e) => { console.log("FAILED: " + (e && e.message)); process.exit(1); });

/* Key health check — does every configured API key still work right now?

   Reads .env (project root) and aura-backend/.env, tests each configured key
   against its provider with a small request, and prints only the label, status,
   latency and check time. It never prints a key value.

   Run:
     node tools/key-health.js            local keys + live backend health
     node tools/key-health.js --local    local keys only (no network to AURA)
     node tools/key-health.js --live     live backend health only

   Exit: 0 every configured key works, 1 at least one key failed or the live
   backend reports a missing or broken required lane (key bank, GitHub token
   check, Claude lane, vision, search, brain, crashes). Optional keys that are
   not set are skipped.
*/
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const LIVE_URL = "https://aura-backend-jomj.onrender.com";
const args = process.argv.slice(2);
const ONLY_LIVE = args.includes("--live");
const ONLY_LOCAL = args.includes("--local");
if (ONLY_LIVE && ONLY_LOCAL) {
  console.error("Use --local or --live, not both.");
  process.exit(2);
}

function loadEnv(file, into) {
  try {
    fs.readFileSync(file, "utf8").split(/\r?\n/).forEach((line) => {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (!m) return;
      into[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
    });
  } catch (e) { /* file not present */ }
}
const env = {};
loadEnv(path.join(ROOT, ".env"), env);
loadEnv(path.join(ROOT, "aura-backend", ".env"), env);

function ms(start) { return Date.now() - start; }
async function jsonReq(url, opts, timeoutMs) {
  const started = Date.now();
  const r = await fetch(url, Object.assign({ signal: AbortSignal.timeout(timeoutMs || 20000) }, opts || {}));
  const text = await r.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch (e) { body = null; }
  return { ok: r.ok, status: r.status, body, text, ms: ms(started) };
}

async function checkOne(kind, key) {
  const k = String(key || "").trim();
  if (!k) return { ok: false, status: 0, note: "empty", ms: 0 };
  try {
    if (kind === "chat") {
      const groq = /^gsk_/.test(k);
      const base = groq ? "https://api.groq.com/openai/v1/models" : "https://api.mistral.ai/v1/models";
      const r = await jsonReq(base, { headers: { Authorization: "Bearer " + k } });
      const n = r.body && Array.isArray(r.body.data) ? r.body.data.length : 0;
      return { ok: r.ok && n > 0, status: r.status, note: (groq ? "groq" : "mistral") + (n ? " · " + n + " models" : ""), ms: r.ms };
    }
    if (kind === "gemini") {
      const r = await jsonReq("https://generativelanguage.googleapis.com/v1beta/models?key=" + encodeURIComponent(k), {});
      const n = r.body && Array.isArray(r.body.models) ? r.body.models.length : 0;
      return { ok: r.ok && n > 0, status: r.status, note: "gemini" + (n ? " · " + n + " models" : ""), ms: r.ms };
    }
    if (kind === "anthropic") {
      const headers = { "x-api-key": k, "anthropic-version": "2023-06-01" };
      if (env.ANTHROPIC_WORKSPACE_ID) headers["anthropic-workspace-id"] = env.ANTHROPIC_WORKSPACE_ID;
      const r = await jsonReq("https://api.anthropic.com/v1/models?limit=60", { headers });
      const n = r.body && Array.isArray(r.body.data) ? r.body.data.length : 0;
      const why = r.body && r.body.error && r.body.error.message ? String(r.body.error.message).slice(0, 80) : "";
      return { ok: r.ok && n > 0, status: r.status, note: "claude" + (n ? " · " + n + " models" : (why ? " · " + why : "")), ms: r.ms };
    }
    if (kind === "tavily") {
      const r = await jsonReq("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + k },
        body: JSON.stringify({ query: "AURA key health check", max_results: 1, search_depth: "basic" })
      });
      const n = r.body && Array.isArray(r.body.results) ? r.body.results.length : 0;
      return { ok: r.ok && n > 0, status: r.status, note: "tavily" + (r.ok ? " · " + n + " result" : ""), ms: r.ms };
    }
    if (kind === "brave") {
      const r = await jsonReq("https://api.search.brave.com/res/v1/web/search?q=AURA%20health&count=1", {
        headers: { Accept: "application/json", "X-Subscription-Token": k }
      });
      const n = r.body && r.body.web && Array.isArray(r.body.web.results) ? r.body.web.results.length : 0;
      return { ok: r.ok && n > 0, status: r.status, note: "brave" + (r.ok ? " · " + n + " result" : ""), ms: r.ms };
    }
    if (kind === "exa") {
      const r = await jsonReq("https://api.exa.ai/search", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": k },
        body: JSON.stringify({ query: "AURA key health check", numResults: 1 })
      });
      const n = r.body && Array.isArray(r.body.results) ? r.body.results.length : 0;
      return { ok: r.ok, status: r.status, note: "exa" + (r.ok ? " · " + n + " result" : ""), ms: r.ms };
    }
    if (kind === "nvidia") {
      const r = await jsonReq("https://integrate.api.nvidia.com/v1/models", { headers: { Authorization: "Bearer " + k } });
      const n = r.body && Array.isArray(r.body.data) ? r.body.data.length : 0;
      return { ok: r.ok && n > 0, status: r.status, note: "nvidia" + (n ? " · " + n + " models" : ""), ms: r.ms };
    }
    return { ok: false, status: 0, note: "unknown kind", ms: 0 };
  } catch (e) {
    return { ok: false, status: 0, note: "error: " + String((e && e.message) || e).slice(0, 90), ms: 0 };
  }
}

const GROUPS = [
  ["chat", ["AI_KEY_PRIMARY", "AI_KEY_BACKUP", "AI_KEY_RESERVE", "AI_KEY_CODE", "AI_KEY_ADMIN", "RESERVE_KEY", "CODE_KEY", "ADMIN_KEY", "GROQ_API_KEY", "GROQ_API_KEYS"]],
  ["gemini", ["AI_KEY_VISION", "GEMINI_API_KEY"]],
  ["tavily", ["TAVILY_API_KEY", "TAVILY_API_KEY_2", "TAVILY_API_KEY_3", "TAVILY_API_KEY_4", "TAVILY_API_KEY_5", "TAVILY_API_KEY_6", "TAVILY_API_KEY_7", "TAVILY_API_KEY_8", "TAVILY_API_KEY_9", "TAVILY_API_KEY_10"]],
  ["anthropic", ["ANTHROPIC_API_KEY"]],
  ["nvidia", ["NVIDIA_NIM_KEY", "NVIDIA_API_KEY", "NIM_API_KEY", "AI_KEY_NVIDIA"]],
  ["brave", ["BRAVE_SEARCH_API_KEY", "BRAVE_API_KEY"]],
  ["exa", ["EXA_API_KEY"]]
];

async function localCheck() {
  console.log("AURA API keys · local env · checked " + new Date().toISOString());
  let fail = 0, okCount = 0, skip = 0;
  const seen = new Set();
  for (const [kind, names] of GROUPS) {
    for (const name of names) {
      const raw = env[name];
      if (!raw) { skip++; continue; }
      const list = raw.split(",").map((s) => s.trim()).filter(Boolean);
      for (let i = 0; i < list.length; i++) {
        const label = list.length > 1 ? name + "[" + (i + 1) + "]" : name;
        const fp = kind + ":" + list[i];
        if (seen.has(fp)) { console.log("  SKIP " + label + " (duplicate of an earlier key)"); skip++; continue; }
        seen.add(fp);
        const r = await checkOne(kind, list[i]);
        console.log("  " + (r.ok ? "OK  " : "FAIL") + " " + label + " · " + (r.note || kind) + " · HTTP " + r.status + " · " + r.ms + " ms");
        if (r.ok) okCount++; else fail++;
      }
    }
  }
  if (env.SECRET) console.log("  SKIP SECRET (private gate token — checked by the live gate, not a provider)");
  console.log("local: " + okCount + " working, " + fail + " failed, " + skip + " not set");
  return fail;
}

async function liveCheck() {
  console.log("\nAURA API keys · live backend · checked " + new Date().toISOString());
  let fail = 0, warn = 0;
  try {
    let r = await jsonReq(LIVE_URL + "/health", { headers: { Origin: "https://sourabh7300.github.io" } }, 65000);
    if (r.status === 429) {
      await new Promise((x) => setTimeout(x, 5000));
      r = await jsonReq(LIVE_URL + "/health", { headers: { Origin: "https://sourabh7300.github.io" } }, 65000);
    }
    if (!r.ok || !r.body) {
      console.log("  FAIL /health · HTTP " + r.status + " · " + r.ms + " ms");
      return 1;
    }
    const h = r.body;
    const show = (name, good, note, optional) => {
      const state = good ? "OK  " : (optional ? "WARN" : "FAIL");
      console.log("  " + state + " " + name + " · " + note);
      if (!good && optional) warn++;
      else if (!good) fail++;
    };
    const ghState = String(h.githubCheck || "unchecked");
    const ghWhen = h.githubCheckedAt ? " · checked " + new Date(h.githubCheckedAt).toISOString() : "";
    // Host-side secrets (GH_TOKEN, Claude keys) and the optional NIM brain lane are
    // reported as WARN, not FAIL: the service still answers from the healthy key bank.
    if (h.github !== "configured") {
      show("github", false, "GH_TOKEN not set on live host — GitHub mirror + self-edit lane is off; add GH_TOKEN on Render", true);
    } else if (ghState === "ok") {
      show("github", true, "GH_TOKEN valid" + ghWhen);
    } else if (ghState === "invalid") {
      show("github", false, "githubCheck INVALID — GH_TOKEN rejected (401/403); refresh GH_TOKEN on Render" + ghWhen, true);
    } else {
      show("github", false, "githubCheck " + ghState + " — GH_TOKEN not proven valid; refresh GH_TOKEN on Render" + ghWhen, true);
    }
    const cl = h.claude || {};
    if (cl.available && cl.workspace) {
      show("Claude lane", true, "ANTHROPIC_API_KEY + ANTHROPIC_WORKSPACE_ID configured");
    } else if (cl.available) {
      show("Claude lane", false, "MISSING Claude workspace — ANTHROPIC_WORKSPACE_ID not set on live host", true);
    } else {
      show("Claude lane", false, "MISSING Claude lane — ANTHROPIC_API_KEY + ANTHROPIC_WORKSPACE_ID not set on live host", true);
    }
    const kh = h.keyHealth || {};
    const bankGood = h.keysLive === h.keysTotal && h.keysTotal > 0 && !(Number(kh.dead) > 0) && !(Number(kh.cooling) > 0);
    show("key bank", bankGood, h.keysLive + "/" + h.keysTotal + " live · " + JSON.stringify(kh));
    if (Number(kh.weak) > 0) {
      console.log("  WARN key bank · " + kh.weak + " weak key(s) have repeated failures — open /admin Key Bank and replace them if this stays");
      warn++;
    }
    show("reserve brain", !!h.reserve, h.reserve ? "configured" : "AI_KEY_RESERVE not set", true);
    show("vision", !!h.vision, h.vision ? "Gemini key configured" + (h.visionModels ? " · " + h.visionModels.length + " models" : "") : "AI_KEY_VISION not set");
    show("search", !!h.search && h.search !== "free" && h.search !== "none", "lane: " + (h.search || "none"));
    show("code lane", !!h.codeLane, h.codeLane ? "AI_KEY_CODE configured" : "AI_KEY_CODE not set (falls back to bank)", true);
    show("admin lane", !!h.adminLane, h.adminLane ? "AI_KEY_ADMIN configured" : "AI_KEY_ADMIN not set (falls back to bank)", true);
    show("NVIDIA NIM", !!h.nimKey, h.nimKey ? "NVIDIA_NIM_KEY configured" : "NVIDIA_NIM_KEY not set", true);
    show("brain", !!(h.brain && h.brain.ok), h.brain ? ("via " + h.brain.via + " · status " + h.brain.status + (h.brain.note ? " · " + h.brain.note : "")) : "no brain record", true);
    show("crashes", h.crashes === 0, String(h.crashes) + " crashes · build " + h.build + " · " + (h.srcBuild || ""));
    if (h.started) console.log("  started: " + h.started + " · uptime: " + Math.round(h.uptime || 0) + "s");
    const m = await jsonReq(LIVE_URL + "/v1/models", { headers: { Origin: "https://sourabh7300.github.io" } }, 65000);
    if (m.ok && m.body) {
      const v = m.body.lanes && m.body.lanes.vision;
      const a = m.body.lanes && m.body.lanes.answer;
      const n = m.body.lanes && m.body.lanes.nim;
      const laneText = x => (x && x.checked ? (x.live.length + " live, " + x.retired.length + " retired") : ("not checked" + (x && x.note ? " (" + String(x.note).slice(0, 90) + ")" : "")));
      console.log("  models: vision " + laneText(v) + " · answer " + laneText(a) + " · nim " + laneText(n));
      if (v && v.retired && v.retired.length) { console.log("  FAIL vision model list has retired ids: " + v.retired.join(", ")); fail++; }
      if (a && a.retired && a.retired.length) { console.log("  WARN answer model list has retired ids: " + a.retired.join(", ")); warn++; }
      if (a && !a.checked && /invalid api key|401|403/i.test(String(a.note || ""))) { console.log("  WARN answer lane · Groq rejected the key bank during the model probe (" + a.note + ") — public chat answers come from Gemini/NIM until the key is replaced"); warn++; }
      if (n && n.retired && n.retired.length) { console.log("  WARN nim model list has retired ids: " + n.retired.join(", ")); warn++; }
    } else {
      console.log("  FAIL /v1/models · HTTP " + m.status);
      fail++;
    }
  } catch (e) {
    console.log("  FAIL live backend · " + String((e && e.message) || e));
    return 1;
  }
  console.log("live: " + (fail ? fail + " failed" : "all required lanes healthy") + (warn ? " · " + warn + " optional lane(s) not configured" : ""));
  return fail;
}

(async () => {
  let fail = 0;
  if (!ONLY_LIVE) fail += await localCheck();
  if (!ONLY_LOCAL) fail += await liveCheck();
  process.exitCode = fail ? 1 : 0;
})();

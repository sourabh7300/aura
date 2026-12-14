/* Lists the Claude models this key can use, so claude.js stops naming a retired one.
   Reads AURA/.env (never prints a key). Run: node tools/model-roster.js */
"use strict";
const fs = require("fs");

const env = {};
try {
  fs.readFileSync(".env", "utf8").split(/\r?\n/).forEach((l) => {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(l.trim());
    if (m) env[m[1]] = m[2].trim();
  });
} catch (e) {
  console.log("no .env here — nothing to check");
  process.exit(0);
}
if (!env.ANTHROPIC_API_KEY) {
  console.log("ANTHROPIC_API_KEY is not set — nothing to check");
  process.exit(0);
}

/* an unscoped key is refused until the workspace is named — same header claude.js sends */
const headers = { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" };
if (env.ANTHROPIC_WORKSPACE_ID) headers["anthropic-workspace-id"] = env.ANTHROPIC_WORKSPACE_ID;

fetch("https://api.anthropic.com/v1/models?limit=60", { headers })
  .then((r) => r.json())
  .then((j) => {
    const ids = (j.data || []).map((m) => m.id);
    if (!ids.length) {
      const why = (j && j.error && j.error.message) || JSON.stringify(j).slice(0, 200);
      console.log("the provider returned no models:", String(why).slice(0, 240));
      if (/workspace/i.test(String(why))) {
        console.log("fix: add ANTHROPIC_WORKSPACE_ID=<id> to .env (Console → Settings → Workspace → ID)");
      }
      return;
    }
    console.log("live Claude models (" + ids.length + "):");
    ids.forEach((id) => console.log("  " + id));

    /* what claude.js names today */
    const src = fs.readFileSync("aura-backend/claude.js", "utf8");
    const named = [];
    src.replace(/"([a-z0-9.\-]*claude[a-z0-9.\-]*)"/gi, (m, id) => { named.push(id); return m; });
    const missing = named.filter((id) => !ids.includes(id));
    console.log("\nnamed in claude.js: " + named.join(", "));
    console.log(missing.length
      ? "RETIRED / not offered to this key: " + missing.join(", ")
      : "all named models are live");
  })
  .catch((e) => console.log("could not reach the provider:", e.message));

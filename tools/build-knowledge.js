/* Builds aura-backend/knowledge-data.json from data that already exists and was written
   by hand for IdeaVeda: 40 business models with real costs/city fit and the funding
   schemes list. Nothing is invented here — the source files are the authority.

   Run: node tools/build-knowledge.js */
"use strict";
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const ideaSrc = path.join(root, "..", "MyPortfolio", ".ideaveda-data.json");
const appSrc = path.join(root, "..", "MyPortfolio", ".iv-build", "entry.js");

const rawIdeas = JSON.parse(fs.readFileSync(ideaSrc, "utf8"));
const ideas = rawIdeas
  .filter(i => i && i.name && i.costTotal > 0 && i.successRate > 0)
  .map(i => ({
    id: i.id,
    name: i.name,
    industry: i.industry || "",
    difficulty: i.difficulty || "",
    launch: i.launch || "",
    cost: i.costTotal,
    costRange: i.costRange || "",
    success: i.successRate,
    cityFit: i.cityFit || {},
    unit: (i.calc && i.calc.unit) || "",
    price: (i.calc && i.calc.price) || 0,
    unitCost: (i.calc && i.calc.unitCost) || 0,
    fixed: (i.calc && i.calc.fixed) || 0
  }));

const app = fs.readFileSync(appSrc, "utf8");
const schemes = [];
/* the bundle stores each scheme as an object literal; fields vary between entries, so
   each one is read on its own instead of demanding one exact shape */
for (const chunk of app.split('{id:"').slice(1)) {
  const head = chunk.slice(0, 1600);
  const field = (k) => {
    const i = head.indexOf(k + ':"');
    if (i < 0) return "";
    let j = i + k.length + 2, s = "";
    while (j < head.length && head[j] !== '"') {
      if (head[j] === "\\") { s += head[j] + head[j + 1]; j += 2; continue; }
      s += head[j++];
    }
    try { return JSON.parse('"' + s + '"'); } catch (e) { return ""; }
  };
  const id = head.slice(0, head.indexOf('"'));
  const name = field("name"), amount = field("amount");
  if (!id || !name || !amount) continue;
  const inds = (head.match(/industries:\[([^\]]*)\]/) || [])[1] || "";
  schemes.push({
    id, name, type: field("type"), amount, rate: field("rate"),
    industries: inds.split(",").map(s => s.trim().replace(/^"|"$/g, "")).filter(Boolean),
    detail: field("detail"), apply: field("apply"), url: field("url")
  });
}
const seen = new Set();
for (let i = schemes.length - 1; i >= 0; i--) {
  if (seen.has(schemes[i].id)) schemes.splice(i, 1); else seen.add(schemes[i].id);
}

if (ideas.length < 30) throw new Error("too few usable ideas: " + ideas.length);
/* the app carries 7 fully written schemes (name, amount, rate, industries, how to apply);
   that is what is real, so that is the floor rather than the marketing count */
if (schemes.length < 7) throw new Error("too few schemes: " + schemes.length);

let built = "";
try {
  built = require("child_process")
    .execSync("git log -1 --format=%cs -- \"../MyPortfolio/.ideaveda-data.json\"", { cwd: root })
    .toString().trim();
} catch (e) {}
const out = { built, ideas, schemes };
fs.writeFileSync(path.join(root, "aura-backend", "knowledge-data.json"), JSON.stringify(out, null, 1) + "\n");
console.log("knowledge-data.json — " + ideas.length + " ideas, " + schemes.length + " schemes");

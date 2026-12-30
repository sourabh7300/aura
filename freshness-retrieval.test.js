/* Freshness retrieval regression — the rule that a moving value must be searched,
   that the result must carry the slot, and that "latest" without evidence is refused.

   Offline and model-free: freshness.js is pure, the wiring assertions read the source.
   Run: node freshness-retrieval.test.js */
"use strict";

const fs = require("fs");
const F = require("./aura-backend/freshness");
const server = fs.readFileSync(__dirname + "/aura-backend/server.js", "utf8");

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  ok   " + name); }
  else { fail++; console.log("  FAIL " + name + (extra !== undefined ? "  → " + extra : "")); }
}

console.log("\nfreshness: which asks must be searched");
ok("a version ask is fresh", F.isFresh("python ka latest version kya hai abhi"));
ok("an identity ask is fresh", F.isFresh("who is the current CEO of OpenAI"));
ok("a code question is not fresh", !F.isFresh("reverse a string in python"));

console.log("\nfreshness: the second query a moving ask earns");
const vul = F.variants("python ka latest version kya hai abhi");
ok("variants keep the original query first", vul[0] === "python ka latest version kya hai abhi");
ok("a version ask asks for official release notes", vul.some(v => /official release notes/i.test(v)), JSON.stringify(vul));
ok("an identity ask gets a plain news phrasing", F.variants("who is the current CEO of OpenAI").some(v => /news/i.test(v)));
ok("variants are unique and capped", F.variants("latest python version").length <= 3);

console.log("\nfreshness: the official home ranks first");
ok("python.org is the official domain for python", F.officialDomains("latest python version").some(d => d === "python.org"));
ok("nodejs.org for node", F.officialDomains("latest node lts").some(d => d === "nodejs.org"));
ok("an unknown product has no official domain", F.officialDomains("best lunch box").length === 0);

console.log("\nfreshness: results are ranked newest and official first");
const ranked = F.rank("latest python version", [
  { title: "What is the Latest Python Version?", snippet: "As of [current date], the latest Python version is Python 3.11.", url: "https://seo.example/python" },
  { title: "Download Python | Python.org", snippet: "Download the latest version of Python. Download Python 3.15.2.", url: "https://www.python.org/downloads/", date: "2026-06-10" },
  { title: "Python 3.13.7 released", snippet: "August 14, 2025, the newest stable version of Python is 3.13.7.", url: "https://news.example/py", date: "2025-08-14" },
]);
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };
ok("python.org is the first result", hostOf(ranked[0].url) === "python.org");
ok("the placeholder page is demoted", hostOf(ranked[ranked.length - 1].url) === "seo.example");

console.log("\nfreshness: a result set must carry the slot");
const good = [
  { title: "Download Python | Python.org", snippet: "Download the latest version of Python. Download Python 3.15.2.", url: "https://www.python.org/downloads/" },
];
const bad = [
  { title: "What is the Latest Python Version?", snippet: "As of [current date], the latest Python version is Python 3.11.", url: "https://seo.example/python" },
];
ok("the official page supports a version answer", F.supports("latest python version", good));
ok("an undated SEO stub does not", !F.supports("latest python version", bad));
ok("a lawsuit story does not support a CEO answer",
  !F.supports("who is the current CEO of OpenAI", [{ title: "California sues OpenAI", snippet: "The state filed a lawsuit over a security incident." }]));
ok("a named CEO supports it",
  F.supports("who is the current CEO of OpenAI", [{ title: "OpenAI's Sam Altman at re:Invent", snippet: "OpenAI CEO Sam Altman said progress is astonishing." }]));
ok("a comma form supports it",
  F.supports("who is the current CEO of OpenAI", [{ title: "Who runs OpenAI", snippet: "Sam Altman, CEO of OpenAI, has led the company since 2019." }]));
ok("a petition naming someone else's CEO does not",
  !F.supports("who is the current CEO of OpenAI", [{ title: "Elon Musk backs petition", snippet: "Elon Musk backs a petition to reinstate Jensen Huang as Nvidia CEO, as OpenAI faces lawsuits." }]));
ok("the person extractor refuses that petition",
  F.quickPerson("who is the current CEO of OpenAI", [{ title: "Elon Musk backs petition", snippet: "Elon Musk backs a petition to reinstate Jensen Huang as Nvidia CEO, as OpenAI faces lawsuits." }]) === null);
ok("the person extractor reads the comma form",
  (F.quickPerson("who is the current CEO of OpenAI", [{ title: "Who runs OpenAI", snippet: "Sam Altman, CEO of OpenAI, has led the company since 2019." }]) || {}).name === "Sam Altman");
ok("a bare date line is not evidence", !F.supports("latest python version", "CURRENT DATE & TIME: Friday 4 December 2026"));
ok("an LTS line named by bare major is support for an LTS ask",
  F.supports("latest node LTS version", [{ title: "Node.js Releases", url: "https://nodejs.org/en/about/previous-releases", snippet: "v26 Lithium is the Active LTS line." }]));
ok("an undated blog naming a version is not support",
  !F.supports("latest python version", [{ title: "A blog", snippet: "The latest Python version is 3.11." }]));
ok("a recently dated version page is support",
  F.supports("latest python version", [{ title: "Python 3.15 released", snippet: "The latest stable version is 3.15.2.", date: "2026-10-25" }]));
ok("a bare major is not support for a plain version ask",
  !F.supports("latest python version", [{ title: "Python", snippet: "v26 is the Active LTS line." }]));

console.log("\nfreshness: the official page states the release");
const pyHtml = '<a href="/downloads/release/python-3160/">Python 3.16</a> pre-release test versions' +
  '<a href="/downloads/release/python-3152/">Download Python 3.15.2</a>';
const pyPage = F.officialVersion("https://www.python.org/downloads/", pyHtml);
ok("python.org's download line is the stable release", pyPage && pyPage.raw === "3.15.2", pyPage && pyPage.raw);
const nodeJson = JSON.stringify([
  { version: "v27.0.0", lts: false, date: "2026-10-29" },
  { version: "v26.14.0", lts: "Lithium", date: "2026-11-30" },
  { version: "v24.23.0", lts: "Krypton", date: "2026-11-30" },
]);
const nodePage = F.officialVersion("https://nodejs.org/dist/index.json", nodeJson);
ok("the Node index answers with the Active LTS line", nodePage && nodePage.raw === "26.14.0", nodePage && nodePage.raw);
ok("a non-LTS current release is not the LTS answer", nodePage && !/27\./.test(nodePage.raw));
ok("the official snapshot satisfies support", F.supports("latest node LTS version", [{ url: "https://nodejs.org/dist/index.json", title: "Official", snippet: nodePage.excerpt }]));

console.log("\nfreshness: versions are compared, pre-releases ignored");
ok("the newest stable version wins", F.bestVersion("Python 3.15.2 is the latest stable release").raw === "3.15.2");
ok("a pre-release is not the latest stable", F.bestVersion("Python 3.16 pre-release is planned for 2027; latest stable is 3.15.2").raw === "3.15.2");
ok("3.14.3 is behind 3.15.2", F.staleClaim("latest python version", "Python 3.14.3 is the latest stable version.", "Download Python 3.15.2") === true);
ok("3.15.2 is not behind 3.15.2", F.staleClaim("latest python version", "Python 3.15.2 is the latest stable version.", "Download Python 3.15.2") === false);
ok("Node 24 is behind Node 26 LTS", F.staleClaim("latest node LTS version", "The latest Node.js LTS version is 24.22.0.", "Node.js 26 is the Active LTS line.") === true);
ok("a non-claim is never stale", F.staleClaim("latest python version", "Python is a programming language.", "Download Python 3.15.2") === false);

console.log("\nfreshness: the wiring gives search its whole chance");
ok("a moving ask gets a 12s prep budget in the proxy lane", /__freshAsk \? 12000 : 3500/.test(server));
ok("and in the stream lane", /__live \? 12000 : 2200/.test(server));
ok("variant queries run when the first set has no slot", /\[retrieval\] alts=/.test(server));
ok("official domains are passed to the search provider", /include_domains: doms/.test(server));
ok("evidence carries its publish date", /\(published " \+ String\(h\.date\)/.test(server));
ok("the newest dated source wins in the prompt", /the source with the newest published date wins/.test(server));
ok("an unsupported newest claim is replaced, not shipped", /unverifiedLine\(q\)/.test(server) && /NO EVIDENCE, NO "LATEST"/.test(server));
ok("the claim gate only fires without support", /if \(!FR\.supports\(q, __ev\)\)/.test(server));
ok("the repair lane looks twice too", /FR\.supports\(q, hits\)/.test(server));
ok("an official slot is answered from the evidence, not re-worded", /function freshQuick\(ask, ev\)/.test(server) && /model: "live evidence"/.test(server));
ok("both lanes take the deterministic answer", /freshQuick\(__fq, __ev/.test(server) && /freshQuick\(__evq, __ev\)/.test(server));
ok("the official release page is fetched directly", /FR\.officialVersion\(u, page\)/.test(server));
ok("the holder repair reads names with the same rule", /function roleNames\(evidence, ask\)/.test(server) && /FR\.quickPerson\(ask/.test(server));
ok("a petition headline cannot name the holder",
  F.quickPerson("who is the current CEO of OpenAI", [{ title: "Elon Musk backs petition", snippet: "Elon Musk backs a petition to Reinstate Jensen Huang as Nvidia CEO. OpenAI faces lawsuits." }]) === null);
ok("a sentence mentioning another company's CEO does not pass",
  F.quickPerson("who is the current CEO of OpenAI", [{ title: "Markets", snippet: "Jensen Huang as Nvidia CEO spoke, while OpenAI raised money." }]) === null);
ok("a product pair is not a person", !F.looksLikePerson("Recent Xbox"));
ok("a headline verb is not a name", !F.looksLikePerson("Reinstate Jensen Huang"));
ok("a real name passes", F.looksLikePerson("Sam Altman"));
ok("the extractor refuses a product pair as the CEO",
  F.quickPerson("who is the current CEO of Microsoft", [{ title: "Xbox news", snippet: "Recent Xbox is the CEO of Microsoft." }]) === null);

console.log("\nRAG: the uploaded file is found with the right words (28 Dec 2026)");
ok("RAG asks the topic-aware question, not the whole transcript blob", /RAG\.retrieve\(ragOwner\(req\), query, 5\)/.test(server) && /searchQuery\(messages\)\) \|\| currentAsk\(ask\.content\)/.test(server));
ok("the stream lane gives a first document query more than 1.2s", /deadline\(withRagContext\(messages, req\), 4000, messages\)/.test(server));
(async function () {
  const { createRag } = require("./aura-backend/rag");
  const rag = createRag({});
  await rag.addFile("u1", { name: "policy.pdf", text: "Refunds are allowed within seven days of purchase.\n\nShipping takes ten working days for remote areas.", pages: 2 });
  const hit = await rag.retrieve("u1", "refund policy", 2);
  ok("stemming links refund with refunds", hit.length > 0 && /refund/i.test(hit[0].text), JSON.stringify(hit.map(h => h.text)));
  ok("the chunk keeps its file name and page", hit.length > 0 && hit[0].file === "policy.pdf" && hit[0].page >= 1);

  const rag2 = createRag({});
  await rag2.addFile("u2", { name: "a.txt", text: "The capital of a country is its main city." });
  await rag2.addFile("u2", { name: "c.txt", text: "Capital letters start a sentence." });
  await rag2.addFile("u2", { name: "b.txt", text: "Canberra is a city in Australia." });
  const rare = await rag2.retrieve("u2", "capital canberra", 3);
  ok("the rare word outranks the common word", rare.length > 0 && rare[0].file === "b.txt", JSON.stringify(rare.map(h => h.file + ":" + h.text)));

  const rag3 = createRag({});
  await rag3.addFile("u4", { name: "exact.txt", text: "Our refund policy is simple and fair." });
  await rag3.addFile("u4", { name: "split.txt", text: "Policy number 12 covers a refund request made yesterday." });
  const phrase = await rag3.retrieve("u4", "refund policy", 2);
  ok("the exact phrase wins", phrase.length > 0 && phrase[0].file === "exact.txt", JSON.stringify(phrase.map(h => h.file)));

  console.log("");
  if (fail) { console.log(fail + " check(s) failed, " + pass + " passed"); process.exit(1); }
  console.log("all " + pass + " freshness-retrieval checks passed");
})().catch(e => { console.error("RAG test crashed:", e); process.exit(1); });

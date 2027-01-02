#!/usr/bin/env node
/* Daily outreach helper for AURA. No network, no keys, no sending.

   Usage (run from the repo root):
     node tools/outreach-today.js                  today's plan: due follow-ups + next 5 queued emails
     node tools/outreach-today.js stats            counts by status
     node tools/outreach-today.js mark <email> <status> [threadId] [--date YYYY-MM-DD]
     node tools/outreach-today.js followup <email> <threadId> [--date YYYY-MM-DD]
     node tools/outreach-today.js add "<email>,<name>,<org>,<city>,<source>"
     node tools/outreach-today.js remove <email>   (drops an unverified or weak row)

   Tracker: docs/aura-outreach-tracker.csv
   Template: docs/aura-outreach-email-template.txt
   Routine:  docs/aura-outreach-daily-routine.md

   The script only prints and updates the tracker. You send each email yourself, one
   recipient per email, no CC and no BCC. Follow-up rule: once, after 7 days, only when
   the row is still `sent` or `auto_ack` (no reply, no bounce).
*/
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const CSV = path.join(ROOT, "docs", "aura-outreach-tracker.csv");
const TPL = path.join(ROOT, "docs", "aura-outreach-email-template.txt");
const COLS = ["email", "name", "org", "city", "source", "status", "sent_date", "thread_id", "next_followup", "notes"];
const DAILY = 5;
const FOLLOW_DAYS = 7;
const OPEN = ["sent", "auto_ack", "followup_sent"];

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}
function addDays(day, n) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || ""));
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function daysBetween(a, b) {
  const ma = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(a || ""));
  const mb = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(b || ""));
  if (!ma || !mb) return null;
  const ta = Date.UTC(+ma[1], +ma[2] - 1, +ma[3]);
  const tb = Date.UTC(+mb[1], +mb[2] - 1, +mb[3]);
  return Math.round((tb - ta) / 86400000);
}

/* ---- CSV: small quoted-field parser and writer, fields never contain newlines ---- */
function parseCsv(text) {
  const rows = [];
  let row = [], field = "", q = false;
  const s = String(text || "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (c !== "\r") field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((v) => v !== ""));
}
function csvField(v) {
  const s = String(v == null ? "" : v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function load() {
  const raw = fs.readFileSync(CSV, "utf8");
  const rows = parseCsv(raw);
  const head = rows.shift() || [];
  if (head.join(",") !== COLS.join(",")) { console.error("Tracker header is not as expected: " + COLS.join(",")); process.exit(2); }
  const out = rows.map((r) => {
    const o = {};
    COLS.forEach((c, i) => { o[c] = (r[i] || "").trim(); });
    return o;
  });
  if (!out.length) { console.error("Tracker has no rows."); process.exit(2); }
  return out;
}
function save(rows) {
  const lines = [COLS.join(",")].concat(rows.map((o) => COLS.map((c) => csvField(o[c])).join(",")));
  fs.writeFileSync(CSV, lines.join("\n") + "\n");
}
function find(rows, email) {
  const key = String(email || "").trim().toLowerCase();
  return rows.find((r) => r.email.toLowerCase() === key);
}

/* ---- template ---- */
function loadTemplate() {
  const raw = fs.readFileSync(TPL, "utf8").replace(/\r\n/g, "\n");
  const out = {};
  const re = /^\[([A-Z_]+)\]\s*$/m;
  const parts = raw.split(re);
  for (let i = 1; i < parts.length; i += 2) {
    const name = parts[i];
    const body = parts[i + 1].split("\n").map((l) => l.replace(/^#.*$/, "")).join("\n").trim();
    out[name] = body;
  }
  return out;
}
function fill(text, row) {
  return String(text || "").replace(/\{\{org\}\}/g, row.org || row.name || "there").replace(/\{\{name\}\}/g, row.name || row.org || "there");
}

/* ---- rules the tracker must not break ---- */
function problem(row) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) return "email looks wrong";
  if (!/^https?:\/\//.test(row.source)) return "official source link missing";
  if (/jaipur|jecrc/i.test(row.city + " " + row.org + " " + row.source)) return "Jaipur / JECRC contact: skip";
  if (/[\u0000-\u001f]/.test(row.email + row.name + row.org + row.city)) return "control character in row";
  return "";
}
function warnSkipped(rows) {
  const bad = rows.filter((r) => r.status === "queued" && problem(r));
  if (!bad.length) return false;
  console.log("\nSKIPPED (fix or remove these rows):");
  for (const r of bad) console.log("  - " + r.email + " (" + r.org + "): " + problem(r));
  return true;
}

/* ---- plan ---- */
function plan(day) {
  const rows = load();
  const tpl = loadTemplate();
  const dueFollow = rows.filter((r) => {
    if (r.status !== "sent" && r.status !== "auto_ack") return false;
    if (!r.sent_date) return false;
    const age = daysBetween(r.sent_date, day);
    if (age == null || age < FOLLOW_DAYS) return false;
    if (r.next_followup && r.next_followup > day) return false;
    return true;
  });
  const usable = rows.filter((r) => r.status === "queued" && !problem(r));
  /* one daily budget of 5 sends: due follow-ups go first, new emails take what is left */
  const followShown = dueFollow.slice(0, DAILY);
  const send = usable.slice(0, Math.max(0, DAILY - followShown.length));
  const already = rows.filter((r) => r.status === "followup_sent").length;

  console.log("AURA outreach - " + day);
  console.log("tracker: " + path.relative(ROOT, CSV));
  console.log("queued: " + usable.length + " | sent: " + rows.filter((r) => r.status === "sent").length +
    " | auto_ack: " + rows.filter((r) => r.status === "auto_ack").length +
    " | replied: " + rows.filter((r) => r.status === "replied").length +
    " | bounced: " + rows.filter((r) => r.status === "bounced").length +
    " | followup_sent: " + already);

  console.log("\n=== STEP 1: CHECK (do this first, 3 minutes) ===");
  console.log("Gmail -> Inbox, Spam and All Mail. Search: from:(mailer-daemon OR postmaster) newer_than:8d");
  console.log("For every address below: if there is a human reply -> mark replied and answer it;");
  console.log("if there is a bounce -> mark bounced and do NOT follow up.");

  console.log("\n=== STEP 2: FOLLOW-UPS DUE (one per person, reply on the same thread) ===");
  if (!dueFollow.length) {
    console.log("None today.");
  } else {
    console.log(dueFollow.length + " due. Today's budget is " + DAILY + " sends, so " + followShown.length + " now; the rest wait for tomorrow.");
    followShown.forEach((r, i) => {
      console.log("\n--- Follow-up " + (i + 1) + " of " + followShown.length + " ---");
      console.log("To: " + r.email + "  (" + r.org + " · sent " + r.sent_date + " · thread " + (r.thread_id || "?") + ")");
      console.log("Subject: " + tpl.FOLLOWUP_SUBJECT);
      console.log(fill(tpl.FOLLOWUP_BODY, r));
      console.log("After sending: node tools/outreach-today.js followup " + r.email + " <new-thread-id>");
    });
  }

  console.log("\n=== STEP 3: NEW EMAILS TODAY (" + send.length + " of the " + DAILY + " daily slots, one recipient per email, no CC/BCC) ===");
  if (!send.length) {
    if (usable.length) console.log("No new-email slot left today: the daily budget of " + DAILY + " goes to the due follow-ups above.");
    else console.log("No queued contacts left. Add new ones with: node tools/outreach-today.js add \"email,name,org,city,source\"");
  } else {
    send.forEach((r, i) => {
      console.log("\n--- New email " + (i + 1) + " of " + send.length + " ---");
      console.log("To: " + r.email + "  (" + r.org + ", " + (r.city || "city not stated") + ")");
      console.log("Source (verify the email is still on this page): " + r.source);
      console.log("Subject: " + tpl.SUBJECT);
      console.log(fill(tpl.BODY, r));
      console.log("After sending: node tools/outreach-today.js mark " + r.email + " sent <thread-id>");
    });
  }
  const left = Math.max(0, usable.length - send.length);
  console.log("\nQueued after today's batch: " + left + " (about " + Math.ceil(left / DAILY) + " more send-days at " + DAILY + "/day).");
  console.log("Follow-up date for new sends: " + addDays(day, FOLLOW_DAYS) + " (7 days later, only if no reply and no bounce).");
  console.log("Rules: one recipient per email; no CC/BCC; no JECRC/Jaipur; no phone or secret; one follow-up only.");
  warnSkipped(rows);
}

/* ---- commands ---- */
const argv = process.argv.slice(2);
let day = today();
const di = argv.indexOf("--date");
if (di >= 0) { day = argv[di + 1] || day; argv.splice(di, 2); }
const cmd = argv[0] || "plan";

if (cmd === "plan") {
  plan(day);
} else if (cmd === "stats") {
  const rows = load();
  const by = {};
  rows.forEach((r) => { by[r.status || "(blank)"] = (by[r.status || "(blank)"] || 0) + 1; });
  console.log("AURA outreach tracker - " + rows.length + " rows");
  Object.keys(by).sort().forEach((k) => console.log("  " + k + ": " + by[k]));
  const bad = rows.filter((r) => r.status === "queued" && problem(r));
  if (bad.length) { console.log("\nRows that would be skipped:"); bad.forEach((r) => console.log("  - " + r.email + ": " + problem(r))); }
} else if (cmd === "mark") {
  const email = argv[1], status = argv[2], thread = argv[3] || "";
  if (!email || !status) { console.error("Usage: mark <email> <status> [threadId] [--date YYYY-MM-DD]"); process.exit(2); }
  const rows = load();
  const r = find(rows, email);
  if (!r) { console.error("Not in tracker: " + email); process.exit(2); }
  r.status = status;
  if (thread) r.thread_id = thread;
  if (status === "sent" || status === "auto_ack") {
    r.sent_date = day;
    r.next_followup = addDays(day, FOLLOW_DAYS);
  } else if (status === "followup_sent") {
    r.next_followup = "";
    r.notes = (r.notes ? r.notes + "; " : "") + "follow-up sent " + day;
  } else if (status === "replied" || status === "bounced" || status === "closed") {
    r.next_followup = "";
  }
  save(rows);
  console.log("Updated " + r.email + ": status=" + r.status + (r.sent_date ? ", sent=" + r.sent_date : "") + (r.next_followup ? ", next follow-up=" + r.next_followup : ""));
} else if (cmd === "followup") {
  const email = argv[1], thread = argv[2] || "";
  if (!email) { console.error("Usage: followup <email> <threadId> [--date YYYY-MM-DD]"); process.exit(2); }
  const rows = load();
  const r = find(rows, email);
  if (!r) { console.error("Not in tracker: " + email); process.exit(2); }
  if (r.status === "replied" || r.status === "bounced") { console.error("Skip: " + r.email + " is " + r.status + " — do not follow up."); process.exit(1); }
  if (r.status === "followup_sent") { console.error("Skip: one follow-up was already sent to " + r.email + "."); process.exit(1); }
  r.status = "followup_sent";
  if (thread) r.thread_id = thread;
  r.next_followup = "";
  r.notes = (r.notes ? r.notes + "; " : "") + "follow-up sent " + day;
  save(rows);
  console.log("Updated " + r.email + ": status=followup_sent on " + day + " — closed after this, no more follow-ups.");
} else if (cmd === "remove") {
  const email = argv[1];
  if (!email) { console.error("Usage: remove <email>"); process.exit(2); }
  const rows = load();
  const r = find(rows, email);
  if (!r) { console.error("Not in tracker: " + email); process.exit(2); }
  if (r.status && r.status !== "queued") { console.error("Refusing to remove " + r.email + ": already " + r.status + " (mark it closed instead)."); process.exit(1); }
  save(rows.filter((x) => x !== r));
  console.log("Removed " + r.email + " (" + r.org + ") from the tracker.");
} else if (cmd === "add") {
  const line = argv.slice(1).join(" ");
  if (!line) { console.error("Usage: add \"email,name,org,city,source\""); process.exit(2); }
  const parts = parseCsv(line)[0] || [];
  const r = {};
  COLS.forEach((c, i) => { r[c] = (parts[i] || "").trim(); });
  r.status = r.status || "queued";
  const why = problem(r);
  if (why) { console.error("Not added: " + why + " (" + r.email + ")"); process.exit(1); }
  const rows = load();
  if (find(rows, r.email)) { console.error("Already in tracker: " + r.email); process.exit(1); }
  rows.push(r);
  save(rows);
  console.log("Added " + r.email + " (" + r.org + ") as queued.");
} else {
  console.error("Unknown command: " + cmd + "\nCommands: plan | stats | mark | followup | add | remove");
  process.exit(2);
}

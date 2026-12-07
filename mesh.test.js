/* Mesh regression — what must stay true about pairing a second device.

   The relay itself needs two live clients (mesh-e2e.js does that against a running
   backend). What can be proven offline is the part that decides whether pairing is
   SAFE and whether a dropped phone recovers: the join guard, the register budget, the
   retry policy, the network facts the panel shows, and the resume path.

   Run: node mesh.test.js */
"use strict";

const fs = require("fs");

const server = fs.readFileSync(__dirname + "/aura-backend/server.js", "utf8");
const page = fs.readFileSync(__dirname + "/hook.html", "utf8");

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  ok   " + name); }
  else { fail++; console.log("  FAIL " + name + (extra !== undefined ? "  → " + extra : "")); }
}
const grab = (src, start, len) => {
  const i = src.indexOf(start);
  return i < 0 ? "" : src.slice(i, i + (len || 2400));
};

console.log("\nmesh: a guessed code cannot be brute-forced");
ok("failed joins are counted per address", /const meshJoinFails = new Map\(\)/.test(server));
ok("there is a hard failure ceiling", /const MESH_JOIN_MAX = (\d+)/.test(server) && Number(RegExp.$1) <= 20);
ok("the block lasts a real window", /const MESH_JOIN_WINDOW = 10 \* 60_000/.test(server));
ok("a blocked address gets 429 + Retry-After, not a 404 loop",
  /if \(meshJoinBlocked\(jip\)\)[\s\S]{0,160}Retry-After[\s\S]{0,160}429/.test(server));
ok("only a wrong code counts as a failure", /if \(!devs\) \{\s*\n\s*meshJoinFail\(jip\)/.test(server));
ok("a successful join clears the counter", /meshJoinOk\(jip\)/.test(server));
ok("the failure map cannot grow without bound", /meshJoinFails\.size > 4000/.test(server));

console.log("\nmesh: codes are not minted in a loop");
ok("register is rate limited per address", /function meshRegOk\(ip\)/.test(server) && /r\.n <= 8/.test(server));
ok("register refuses with 429 and a plain sentence",
  /if \(!meshRegOk\(meshJoinIp\(req\)\)\) return res\.status\(429\)/.test(server));
ok("both paths still demand a six-digit code", /\/\^\\d\{6\}\$\/\.test\(String\(code\)\)/.test(server));

console.log("\nmesh: a dropped phone recovers");
const retry = grab(page, "function meshRetry(", 900);
ok("a retry helper exists", /function meshRetry\(kind, fn, attempt\)/.test(page));
ok("it retries at most twice", /n >= 2/.test(retry));
ok("it never retries a wrong-code block", /too many\|retry-after\|429/i.test(retry));
ok("join keeps the typed code across the retry", /ci\.value = c/.test(page));
ok("host and join both use it", /catch\(meshRetry\("Host", host, n\)\)/.test(page) && /meshRetry\("Join"/.test(page));
ok("returning to the tab or the network resumes the mesh",
  /\["visibilitychange", "focus", "pageshow", "online"\]/.test(page) && /meshResume\(\)/.test(page));

console.log("\nmesh: the panel shows network facts, not vibes");
ok("round-trip time is shown per device", /typeof d\.rtt === "number"/.test(page) && /"ms"/.test(page));
ok("queued orders are shown per device", /d\.pending \?/.test(page) && /queued/.test(page));
ok("the host device is marked", /d\.host \?/.test(page));
ok("the target picker carries the same facts", /label = \(d\.name \|\| "Device"\)/.test(page) && /\u00b7 " \+ d\.rtt/.test(page));
/* live two-client run (4 Dec 2026): rtt was always null because nothing measured it,
   vis meant the opposite of what the relay reads, and results arrived blank */
ok("each poll measures its own round-trip", /mesh\.rtt = Math\.round\(Date\.now\(\) - __pollT0\)/.test(page));
ok("the measured round-trip is sent on the next poll", /rtt: \(typeof mesh\.rtt === "number"/.test(page));
ok("vis means visible, which is what the relay's away flag reads", /vis: document\.visibilityState === "visible"/.test(page));
ok("a result carries the order name and its outcome", /cmd: String\(cmd \|\| ""\)\.slice\(0, 24\)/.test(page) && /ok: ok !== false/.test(page));
ok("the result posts the id the relay reads", /id: \(typeof id === "number" \? id : null\)/.test(page));
ok("the host prints what ran and on which device", /r\.cmd \? r\.cmd \+ " \\u00b7 " : ""/.test(page) && /r\.name \|\| "device"/.test(page));

console.log("\nmesh: a joined phone can send too (6 Dec 2026)");
ok("the relay no longer refuses a member's order",
  !/status\(403\)\.json\(\{ error: "only the host device can send orders"/.test(server));
ok("a sender that is in the room may send",
  /sender !== hostId && !devs\.has\(sender\)/.test(server) &&
  /this device is not in this mesh/.test(server));
ok("a broadcast still never lands back on the sender",
  /list = list\.filter\(t => String\(t\) !== sender\)/.test(server));
ok("the panel's control row is not host-gated", /if\(ctl\) ctl\.style\.display = ""/.test(page));
ok("a lone device runs the order locally instead of an error",
  /if\(!mesh\.code \|\| !\(mesh\.peers > 0\)\)\{[\s\S]{0,220}meshExec\(\{ id: null/.test(page));
const runFn = grab(page, "function meshRun()", 1200);
ok("neither 'Host or join first' nor the host-only error is told to the user",
  !/tell\("Only the host device can send orders"\)/.test(runFn) &&
  !/tell\("Host or join first"\)/.test(runFn));
ok("peers subtracts this device for the host too", /mesh\.peers = Math\.max\(0, j\.peers - 1\)/.test(page));
ok("any member can send through meshHostSend", /if\(!mesh\.code\) return false;/.test(grab(page, "function meshHostSend(", 700)));

console.log("\nmesh: a call goes to the dialer, not to a confirmation card");
const call = grab(page, "function auraCall(", 1400);
ok("the phone is recognised", /function meshIsPhone\(\)/.test(page));
ok("the desktop card is skipped on a phone", /if\(meshIsPhone\(\)\) return true;/.test(call));
ok("the last call is still recorded for a backgrounded page", /window\.__auraLastCall/.test(call));
ok("a name typed in chat orders the phone to dial", /meshHostSend\("callname", who/.test(page));
ok("the phone's own contact dials locally", /if\(hit && meshIsPhone\(\)\)/.test(page) || /!\(hit && meshIsPhone\(\)\)/.test(page));
ok("Hinglish 'mom ko call karo' parses to a name call", /\(\?:ko\\s\+\)\?\(\?:call\|phone\|dial\|milao\)\\s\*\(\?:karo/.test(page) && /callname/.test(page));

ok("sms has a real handler, not 'Unknown order'", /if\(cmd === "sms"\)\{/.test(page) && /sms:\" \+ snum/.test(page));

console.log("\nmesh: nothing private leaks");
ok("an order that queues nowhere runs on this device",
  /if\(j && j\.queued\)/.test(grab(page, "function meshHostSend(", 1600)) &&
  /if\(!j \|\| !j\.queued\)/.test(grab(page, "function meshRun()", 1900)));
ok("the panel never prints an API key", !/X-AURA-Key"\]\s*\)/.test(page));
ok("the mesh relay keeps no message bodies beyond the command ring", /arr\.slice\(-25\)/.test(server));
ok("a command argument is still capped", /String\(arg \?\? ""\)\.slice\(0, 300\)/.test(server));

console.log("");
if (fail) { console.log(fail + " check(s) failed, " + pass + " passed"); process.exit(1); }
console.log("all " + pass + " mesh checks passed");

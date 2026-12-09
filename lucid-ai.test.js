/* Lucid AI: the studio's editing brain goes through the AURA backend proxy. A live run
   showed a request that never came back (62s, HTTP 000) because the server could spend
   15s per attempt on six models and the client had no timeout at all. These checks keep
   both halves fast and honest. Run: node lucid-ai.test.js */
"use strict";
const fs = require("fs");
const path = require("path");

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log("  ok   " + name); }
  else { fail++; console.log("  FAIL " + name + (extra !== undefined ? "  \u2192 " + extra : "")); }
};

const server = fs.readFileSync(path.join(__dirname, "aura-backend", "server.js"), "utf8");
const client = fs.readFileSync(path.join(__dirname, "..", "lucid.html"), "utf8");
const routeStart = server.indexOf('app.post("/v1/lucid/edit"');
const routeEnd = server.indexOf("/* health + root */");
const route = routeStart >= 0 && routeEnd > routeStart ? server.slice(routeStart, routeEnd) : "";

console.log("\nlucid: the proxy answers fast or says so");
ok("the route exists", route.length > 1000, route.length);
ok("model discovery is not awaited in the request path", !/await geminiModels\(\)/.test(route));
ok("the cached list is used instead", /visionModelCache\.names/.test(route));
/* measured: sequential walk let one dead model eat 24s and 2 of 4 calls ended in 503;
   the two leading models now race and the losers are aborted */
ok("the whole thing has a 26s budget", /startedAt \+ 26_000/.test(route));
ok("an upstream 429 gets the pause it asks for", /r\.status === 429 \? 2600/.test(route));
/* Gemini's free window ran dry mid-testing and every edit said "busy" while an idle
   Llama vision lane sat in the same backend */
ok("the Llama vision lane joins after 5s", /await sleep\(5000\)/.test(route) && /groqLane\(\)/.test(route));
ok("its answer is reshaped into what the studio parses", /candidates: \[{ content: \{ parts: \[\{ text: win\.text \}\] \} \}\]/.test(route));
ok("a settled race does not spend the other lane", /if \(settled\) throw new Error\("gemini already answered"\)/.test(route));
ok("the second racer is staggered", /sleep\(600\)\.then\(\(\) => tryModel\(m\)\)/.test(route));
ok("one attempt may take 12s", /Math\.min\(12_000, left\)/.test(route));
ok("the two lead models race", /Promise\.any\(\[...racers, groqLane\(\)\]\)/.test(route));
ok("a winner aborts the losers", /abortAll\(\);/.test(route));
ok("a spent budget is not retried forever", /if \(left < 1500\)/.test(route));
ok("the walked model is reported", /X-Lucid-Model/.test(route));
ok("an aborted attempt is a verdict, not a re-wait", /if \(e && e\.name === "AbortError"\)/.test(route));
ok("the visitor never sees Google's raw 503", /AI abhi thoda busy hai/.test(route));
ok("the visitor's own daily cap is the 429", /if \(lucidOverCap\(req\)\) return res\.status\(429\)/.test(route));

console.log("\nlucid: the studio never waits forever");
ok("the client call has a hard timeout", /AbortSignal\.timeout\(32000\)/.test(client));
ok("the client waits longer than the server, so the server's own line lands first", /startedAt \+ 26_000/.test(route) && /32000/.test(client));
ok("a timeout has its own plain line", /AI ne 32 second me jawab nahi diya/.test(client));
ok("a busy upstream is not called a daily cap", /AI par abhi bahut load hai/.test(route) && !/status\(lastStatus === 429 \? 429/.test(route));
ok("the thinking bubble counts seconds", /soch raha hoon… '\+Math\.round\(\(Date\.now\(\)-tick0\)\/1000\)\+'s'/.test(client) || /soch raha hoon… '/.test(client) && /tick0/.test(client));
ok("a failed call offers one-tap retry", /↻ Try again/.test(client) && /send\(p\)/.test(client));
ok("the daily cap is not retried on the client", /if\(r\.status===429\)/.test(client) && /e\.cap=true/.test(client));
ok("uploads are capped at 1000px", /naturalWidth,\s*im\.naturalHeight,\s*1000\)/.test(client));
ok("frames go up as jpeg 0.8", /toDataURL\('image\/jpeg',\.8\)/.test(client));
ok("the studio posts to the backend, never a key", /LUCID_AI_PROXY='https:\/\/aura-backend-jomj\.onrender\.com\/v1\/lucid\/edit'/.test(client));

console.log("\nlucid: the grade travels as a .cube");
/* a LUT is colour only, so the bake must switch every spatial effect off. The same
   atlas layout is read back by the shader, so a round trip cannot transpose channels. */
ok("the shader takes a 3D grade atlas", /uniform sampler2D T,Bl,C,M,L3;/.test(client) && /vec3 lut3\(vec3 c\)/.test(client));
ok("the atlas is sampled slice by slice", /b0\*n\+cc\.r\*\(n-1\.\)/.test(client) && /mix\(texture2D\(L3,t0\)\.rgb,texture2D\(L3,t1\)\.rgb,b-b0\)/.test(client));
ok("strength mixes the grade in", /if\(u_l3>\.001\)c=mix\(c,lut3\(c\),u_l3\)/.test(client));
ok("the pipe owns a fifth texture for it", /this\.tx=\[0,1,2,3,4\]/.test(client) && /setL3\(img,n\)/.test(client));
ok("the bake turns spatial effects off", /SPATIAL=\['clar','shp','bl','vig','gr','ca','glitch','scan','pix','dist','lb','lm','lexp','lcon','lsat','ltmp','lblur','lclar'\]/.test(client));
ok("the bake runs the real shader", /bp\.setSrc\(lat\);bp\.setLUT\(lutData\(q\.cur\)\);bp\.draw\(q\)/.test(client));
ok("the lattice is 33 slices in a row", /const lat=mc\(n\*n,n\)/.test(client) && /LUT_3D_SIZE '\+n/.test(client));
ok("the file says it is colour only", /colour only \(grain, vignette and lens stay in Lucid\)/.test(client));
ok("a .cube is refused for the right reasons",
  /that is a 1D LUT/.test(client) && client.indexOf("expected '+(n*n*n)+' rows, found ") > 0);
ok("the export tab carries both hands", /id="cubex"/.test(client) && /id="cubei"/.test(client) && /accept="\.cube,text\/plain"/.test(client));
ok("a loaded grade has a strength slider", /ps\(\$\('#cubeamt'\),'Grade strength',0,100,100/.test(client));
ok("batch carries the loaded grade", /if\(pipe&&pipe\.l3img\)pipe2\.setL3\(pipe\.l3img,L3N\)/.test(client));
ok("the command palette can bake one", /A\('Export look as \.cube'/.test(client) && /A\('Load \.cube grade'/.test(client));
ok("grades are exposed for tooling", /window\.LucidGrades=\{parse:parseCube/.test(client));

console.log("");
if (fail) { console.log(fail + " check(s) failed, " + pass + " passed"); process.exit(1); }
console.log("all " + pass + " lucid-ai checks passed");

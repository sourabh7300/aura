#!/usr/bin/env node
/* ============================================================
   Co-Pilot regression tests — the shipped page, checked.

   The panel lives in hook.html and is injected verbatim into aura.html, so this
   suite reads the REAL aura.html and locks the behaviour that was reported broken:

   · the question is not printed back as "Q: …" (that echo read as a fake answer)
   · the step line ("Looking at your screen…") lives on its own, never in the answer
   · Ask cannot fire twice while one question is in flight
   · a failed read says so once, in plain words
   · the mic names blocked / quiet / offline instead of dying silently
   · the floating panel is requested inside the share tap, so it lands over the
     tab being worked in
   · the recorder sends silence to the speakers (the old graph echoed the mic back
     into its own recording)

     node copilot.test.js
   ============================================================ */
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
let pass = 0, fail = 0;

function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  ✓ " + name); }
  else { fail++; console.log("  ✗ " + name + (extra ? "  → " + extra : "")); }
}
function suite(name, body) { console.log("\n" + name); try { body(); } catch (e) { fail++; console.log("  ✗ suite crashed → " + (e && e.message)); } }
const src = (() => {
  try { return fs.readFileSync(path.join(ROOT, "aura.html"), "utf8"); } catch (e) { return ""; }
})();

suite("the co-pilot answers without echoing the question", () => {
  ok("aura.html is readable", src.length > 10000, String(src.length));
  ok("no answer is prefixed with a Q: line", !/'Q: ' \+ q/.test(src) && src.indexOf("'Q: ' + q") < 0);
  ok("a step line element exists on its own", /id="auraCopProg"/.test(src));
  ok("progress never writes into the answer box", !/answerEl\.textContent = \(co\.qline/.test(src));
  ok("the answer box hides while empty", /answerEl\.style\.display = s \? 'block' : 'none'/.test(src));
  ok("the old suggestion log stays hidden", /function copLogRender\(\)\{[\s\S]{0,200}box\.style\.display = 'none'/.test(src));
});

suite("one question at a time, with an honest failure", () => {
  ok("Ask locks while a question runs", /var asking = false/.test(src) && /if\(asking\) return/.test(src));
  ok("the ask pipeline refuses to run twice", /co\.askBusy = true/.test(src) && /if\(co\.askBusy\) return null/.test(src));
  ok("every step has a deadline", /function copWithin\(p, ms, fallback\)/.test(src));
  ok("a screen that cannot be read still gets an answer, and says so",
    /copAskPlain\(/.test(src) && /Answering without the screen/.test(src) &&
    !/Could not read the screen — ask once more\./.test(src));
  ok("a chip asks its question without typing itself into the box",
    /p\.querySelector\('#auraCopQ'\)\.value = '';\s*\n\s*ask\(ch\.getAttribute\('data-q'\)\)/.test(src));
});

suite("both mics record and transcribe on AURA's own lane", () => {
  ok("the shared recorder exists", /function copRecord\(opts\)/.test(src));
  ok("it uploads to /v1/stt", /BASE \+ '\/v1\/stt'/.test(src));
  ok("a cold start gets one retry", /return once\(\)\.catch\(function\(\)\{ return once\(\); \}\)/.test(src));
  const micBlock = (src.match(/---- the mic ----[\s\S]{0,6000}?var photoBtn/) || [""])[0];
  ok("the co-pilot mic uses the recorder, not the browser speech service",
    /var job = copRecord\(\{/.test(micBlock) && !/SpeechRecognition/.test(micBlock), String(micBlock.length));
  ok("the composer mic rides the same recorder", /if\(window\.__auraHear && window\.__auraHear\.record\) return startHD\(\)/.test(src));
  ok("the recorder seam is exported for tests", /window\.__auraHear = \{ record: copRecord, stt: copSTT, clean: copCleanSpeech \}/.test(src));
  ok("silence is not sent as a question", /thank you for watching/.test(src));
  ok("a glued-on greeting is stripped", /replace\(\/\^\(you/.test(src));
  ok("a second tap cancels instead of stacking", /if\(micJob\)\{ try\{ micJob\.cancel\(\); \}/.test(src));
  ok("the recorder sends silence to the speakers", /ob\[z\] = 0/.test(src));
  ok("speech is detected on loudness or peak", /rms > 0\.006 \|\| peak > 0\.05/.test(src));
  ok("the mic can be inspected when it looks dead", /window\.__auraHearDbg = \{/.test(src));
  ok("failures are one short line, never a raw code", !/Mic error: /.test(src) && /Microphone is blocked/.test(src));
});

suite("an answer is something you can act on", () => {
  ok("the answer carries a copy/speak/retry bar", /id="auraCopActs"/.test(src) && /function copActions\(/.test(src));
  /* measured at 1280x900 and 390x740 on the live page: the panel grew past the bottom
     edge and the action bar sat under it, and the meta line said "screen not shared"
     twice on every screen-less answer */
  ok("the panel is capped to the visible box and scrolls inside", /var maxH = Math\.max\(180, v\.h - 12\)/.test(src) && /el\.style\.maxHeight = maxH/.test(src));
  ok("the placement keeps the whole capped height on screen", /v\.y \+ v\.h - h - 6/.test(src));
  ok("a grown answer re-fits the panel", /if\(panelEl && panelEl\.style\.display !== 'none'\) copClamp\(panelEl\)/.test(src));
  ok("a resize re-fits the panel", /addEventListener\('resize', function\(\)\{ if\(p\.style\.display !== 'none'\)\{ try\{ copActions\(co\.lastA\); \}catch\(e\)\{\}[\s\S]{0,80}copClamp\(p\); \} \}\)/.test(src));
  ok("the meta line repeats no fact", /bits\.indexOf\(b\) === i/.test(src) && /String\(meta\)\.split\(' \\u00b7 '\)/.test(src));
  /* voice turn-taking: measured in the panel, a 1200ms pause plus a tap per turn made
     talking feel like waiting */
  ok("the pause that ends a turn is short", /silenceMs = opts\.silenceMs \|\| 750/.test(src) && /silenceMs: 750/.test(src));
  ok("a clipped first word gets extra room", /Date\.now\(\) - firstVoice < 1200\) \? 500 : 0/.test(src));
  ok("talking over AURA stops AURA", /speechSynthesis\.speaking\) speechSynthesis\.cancel\(\)/.test(src));
  ok("hands-free opens the mic when the answer ends", /u\.onend = copAfterSpeak/.test(src) && /function copAfterSpeak\(\)/.test(src));
  ok("hands-free is a remembered setting", /aura_cop_hands/.test(src) && /id="auraCopHands"/.test(src));
  ok("the bar is rebuilt with every answer, not stacked", /function copActions\(text\)/.test(src) && /box\.innerHTML = ''/.test(src));
  ok("copy uses the clipboard", /function copCopy\(/.test(src) && /navigator\.clipboard\.writeText/.test(src));
  ok("retry re-asks the last real question", /co\.lastQ = q/.test(src) && /kind === 'retry'\).*ask\(co\.lastQ/s.test(src));
  ok("follow-ups ride the same context lane", /data-follow/.test(src) && /Explain that in one simple line/.test(src));
  ok("the model and latency are named under the answer", /id="auraCopMeta"/.test(src) && /Date\.now\(\) - t0/.test(src));
  ok("Escape closes the panel", /e\.key === 'Escape'/.test(src));
  ok("one delegated listener, not one per answer", /p\.addEventListener\('click'/.test(src));
});

suite("a follow-up carries the conversation it belongs to", () => {
  ok("one context block is built from the log", /function copContextMessage\(/.test(src) && /CONVERSATION SO FAR/.test(src));
  ok("the no-screen lane — the default path — sends it", /async function copAskPlain\(question\)[\s\S]{0,900}copContextMessage\(\)/.test(src));
  ok("the screen-text lane sends it too", /async function copAskText\(screenText, question\)[\s\S]{0,1200}copContextMessage\(\)/.test(src));
  ok("every answered turn is remembered, not only vision", /copRemember\(q, out\.answer\)/.test(src) && /copRemember\(q, plain\)/.test(src));
  ok("remembering the same turn twice is a no-op", /last\.q === String\(question \|\| ''\) && last\.a === String\(answer \|\| ''\)/.test(src));
  ok("the log keeps three turns at 300 chars", /co\.log\.slice\(-3\)/.test(src) && /slice\(0, 300\)/.test(src));
  ok("chips reuse the same ask path", /data-follow/.test(src) && /ask\(fol\.getAttribute\('data-follow'\)\)/.test(src));
});

suite("the panel floats over the tab you are working in", () => {
  ok("a dock control exists", /function copDock\(\)/.test(src));
  ok("the float window is requested inside the share tap", /floatReq = window\.documentPictureInPicture\.requestWindow/.test(src));
  ok("a cancelled share closes the float window it opened", /floatReq\.then\(function\(w\)\{ try\{ w\.close\(\)/.test(src));
  ok("the float can be pre-opened by the caller", /async function copFloat\(silent, preWin\)/.test(src));
  ok("floating is a preference, default on", /function copFloatAuto\(\)/.test(src) && /!== '0'/.test(src));
  ok("the PiP button docks when already floating", /if\(!copDock\(\)\) copFloat\(\)/.test(src));
});

suite("the panel stays inside the phone", () => {
  /* measured on 390x844, 390x420 (keyboard-sized) and 844x390 (landscape) frames on
     6 Dec: innerHeight alone puts the window behind the iOS keyboard, the round
     launcher sat on the panel's Ask button, and five action chips needed ~380px in a
     ~294px row. */
  ok("the visible box comes from visualViewport", /function copView\(\)/.test(src) && /vv\.height/.test(src) && /vv\.offsetTop/.test(src));
  ok("the panel is clamped to that box, not to innerHeight", /var t = Math\.min\(Math\.max\(v\.y \+ 6, r\.top\), Math\.max\(v\.y \+ 6, v\.y \+ v\.h - h - 6\)\)/.test(src));
  ok("its width can never exceed the visible width", /var w = Math\.min\(el\.offsetWidth \|\| r\.width, v\.w - 12\)/.test(src));
  ok("a moving visual viewport re-clamps the window", /function copKeepVisible\(el\)/.test(src) && /\['resize','scroll'\]\.forEach/.test(src));
  ok("the panel watches it when it opens", /copKeepVisible\(p\)/.test(src));
  ok("the launcher steps aside while the panel is open", /eye\.style\.display/.test(src) && /dataset\.wasDisplay/.test(src));
  ok("closing the panel gives the launcher back", /wasDisplay \|\|/.test(src));
  ok("the close button goes through copPanel", /#auraCopClose'\)\.onclick = function\(\)\{ copPanel\(false\); \}/.test(src));
  ok("the meta line stays one line", /id="auraCopMeta"[^>]*text-overflow:ellipsis/.test(src));
  ok("five action chips wrap instead of running off", /box\.style\.flexWrap = 'wrap'/.test(src));
  /* natural widths total ~323px against ~290px of room on a 320px phone, which wrapped
     4+1 and left "Next step" alone; a hidden horizontal scroller was the alternative */
  ok("the row is measured, not guessed from a width breakpoint", /if\(fb\.length > 2 && Math\.round\(fb\[0\]\.getBoundingClientRect\(\)\.top\) !== Math\.round\(fb\[fb\.length - 1\]\.getBoundingClientRect\(\)\.top\)\)/.test(src));
  ok("a wrapped row becomes two equal rows (3+2)", /box\.style\.gridTemplateColumns = 'repeat\(3, minmax\(0, 1fr\)\)'/.test(src));
  ok("the fitted row stays a plain flex row", /box\.style\.display = 'flex';/.test(src) && /box\.style\.gridTemplateColumns = '';/.test(src));
  ok("a rotation re-measures the bar", /try\{ copActions\(co\.lastA\); \}catch\(e\)\{\}/.test(src));
});

suite("the four suggestion chips form rows, not a 3+1 spill", () => {
  /* measured in the real panel at 320px (7 Dec): the chips' natural widths total ~327px
     against 280px of room, so the row wrapped 3+1 and the lone "Summarise" looked like a
     broken action bar. At 390px the same four fit one line in 349px. */
  ok("the chip row has its own id to measure", /id="auraCopChips"/.test(src));
  ok("the row is measured, not a width breakpoint", /function copChips\(\)/.test(src) &&
    /getBoundingClientRect\(\)\.top\) !== top/.test(src) && !/@media[^{]*auraCopChips/.test(src));
  ok("a wrapped row becomes two equal rows (2x2)", /box\.style\.gridTemplateColumns = '1fr 1fr'/.test(src) &&
    /box\.style\.display = 'grid'/.test(src));
  ok("a fitting row stays one line with equal widths", /c\.style\.flex = '1 1 0'/.test(src));
  ok("the row is laid out once the panel is visible", /copChips\(\); \}catch\(e\)\{\}/.test(src) &&
    /try\{ copChips\(\); \}catch\(e\)\{\}/.test(src));
  ok("a hidden panel is not measured as 0px", /if\(!pw\) return;/.test(src));
  ok("the panel's own width change re-measures the row", /new ResizeObserver\(function\(\)\{ try\{ copChips/.test(src) && /observe\(p\)/.test(src));
});

console.log("\n" + (fail ? "FAILED " + fail + " of " + (pass + fail) : "all " + pass + " co-pilot checks passed"));
if (fail) process.exitCode = 1;

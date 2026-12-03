/* Real-question checks for the narrowed evidence name guard. */
const fs = require('fs');
const src = fs.readFileSync('aura-backend/server.js', 'utf8');
const a = src.indexOf('const TITLE_WORD');
const b = src.indexOf('/* does an answer contradict the live evidence');
if (a < 0 || b < 0) throw new Error('markers missing');
const fn = new Function('lastUserMsg', 'systemText', src.slice(a, b) + '\n; return { nameConflict, roleNames, roleWord, personNames };');

let pass = 0, fail = 0;
function check(label, q, evidence, answer, expect) {
  const api = fn(() => q, () => evidence);
  const got = api.nameConflict([], answer);
  const ok = got === expect;
  ok ? pass++ : fail++;
  console.log((ok ? '✓' : '✗'), label, '| conflict', got, '(expect', expect + ')');
  if (!ok) console.log('    q=', q, '\n    a=', answer.slice(0, 120));
}

const intelEv = 'LIVE WEB RESULTS (fetched seconds ago):\n[SOURCE 1: live web — Intel cuts more jobs as CEO Lip-Bu Tan continues efficiency push]\nIntel is laying off employees again as CEO Lip-Bu Tan pushes efficiency; former chief Pat Gelsinger was ousted in 2024.';
const coachEv = 'LIVE WEB RESULTS:\nIndia coach Gautam Gambhir said the squad is settled for the series.';
const matchEv = 'LIVE WEB RESULTS:\n[SOURCE 1: Mumbai Indians beat Chennai Super Kings by 5 wickets, IPL final, May 31 2026]';

// 1. real title question, stale short answer → guard fires
check('CEO stale', 'latest Intel CEO 2026', intelEv, 'Pat Gelsinger is Intel\u2019s CEO in 2026.', true);
// 2. same question, correct holder → untouched
check('CEO correct', 'latest Intel CEO 2026', intelEv, 'Lip-Bu Tan is Intel\u2019s CEO.', false);
// 3. a developed answer must never be replaced by the one-liner
check('long answer', 'who is the CEO of Intel', intelEv,
  'Intel\u2019s chief executive is Lip-Bu Tan, who took over in March 2025 after Pat Gelsinger stepped down. He has since cut jobs, sold part of the foundry stake and signed the first external 18A customer, and he still leads the company as of 2026.', false);
// 4. title question in Hinglish
check('Hinglish coach', 'India cricket team ka coach kaun hai', coachEv, 'Rahul Dravid coach hain.', true);
// 5. question that only mentions a title but is not asking who holds it
check('not a title ask', 'explain what a CEO does in a company', intelEv,
  'A CEO runs the company and answers to the board.', false);
// 6. winner question
// winner questions stay with the model: both teams appear in the evidence, so a
// presence test cannot separate winner from loser — the guard must NOT rewrite
check('winner (left to model)', 'who won the IPL final', matchEv, 'Chennai Super Kings won the IPL final.', false);
check('winner correct', 'who won the IPL final', matchEv, 'Mumbai Indians won by 5 wickets.', false);
// even when the evidence does say "winner", the guard stays out of winner calls
check('winner with evidence', 'who won the IPL final',
  'LIVE WEB RESULTS:\nIPL final winner: Mumbai Indians beat Chennai Super Kings by 5 wickets.',
  'Chennai Super Kings won the IPL final.', false);
// 6b. a live test answered "India cricket team ka coach kaun hai" with a bare stale name
check('bare stale name', 'India cricket team ka coach kaun hai', coachEv, 'VVS Laxman.', true);
check('bare correct name', 'India cricket team ka coach kaun hai', coachEv, 'Gautam Gambhir.', false);
// 6c. an event must never be read as the title holder (live retest made "Asian Games"
// the coach and replaced a correct answer with it)
check('event is not a holder', 'India cricket team ka coach kaun hai',
  'LIVE WEB RESULTS:\nThe Asian Games coach said the squad is ready for the series.',
  'VVS Laxman.', false);
// 7. no evidence names a title holder → hands off
check('no holder in evidence', 'who is the CEO of Intel', 'LIVE WEB RESULTS:\nIntel shareholders sue the company after a stock rout.', 'Pat Gelsinger is the CEO.', false);

console.log('\npass ' + pass + ' · fail ' + fail);
if (fail) process.exitCode = 1;

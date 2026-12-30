/* parse-check: extract every inline <script> block and compile it (no execution) */
const fs = require('fs');
const vm = require('vm');
const re = /<script([^>]*)>([\s\S]*?)<\/script[^>]*>/gi;
let m, i = 0, bad = 0;
for (const file of ['aura.html', 'mobile.html']) {
  const full = __dirname + '/' + file;
  if (!fs.existsSync(full)) continue;
  const html = fs.readFileSync(full, 'utf8');
  re.lastIndex = 0;
  while ((m = re.exec(html)) !== null) {
    const attrs = m[1] || '';
    const code = m[2];
    if (/src\s*=/.test(attrs)) continue;      // external script, nothing to parse
    if (/type\s*=\s*["'](?:module|application\/json|application\/ld\+json)/.test(attrs)) continue; // data blocks, not JS
    i++;
    try { new vm.Script(code, { filename: file + '#script' + i }); }
    catch (e) { bad++; console.log('SYNTAX ERROR in ' + file + ' script block ' + i + ': ' + e.message); }
  }
}
console.log('checked ' + i + ' inline script block(s) — ' + (bad ? bad + ' FAILED' : 'all parse OK'));
process.exit(bad ? 1 : 0);

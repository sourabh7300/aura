/* Replace hook.html's <script id="aura-pages"> block with pages-block.html.
   Run from the repo root: node tools/splice-pages.js */
const fs = require('fs');
const h = fs.readFileSync('hook.html', 'utf8');
const next = fs.readFileSync('pages-block.html', 'utf8');
const i = h.indexOf('<script id="aura-pages">');
if (i < 0) { console.error('no aura-pages block'); process.exit(1); }
const j = h.indexOf('</script>', i) + '</script>'.length;
if (j < i) { console.error('no closing tag'); process.exit(1); }
const body = next.trimEnd();
if (!body.startsWith('<script id="aura-pages">')) { console.error('pages-block.html is not the block'); process.exit(1); }
const out = h.slice(0, i) + body + h.slice(j);
fs.writeFileSync('hook.html', out);
console.log('pages block replaced', (j - i), '->', body.length);

/* Rebuild aura.html from hook.html.
   Older builds left copies of the injected modules ABOVE the marker (the non-greedy
   strip stopped at the first </script>), so identical handlers ran twice and the stale
   one won. This now (1) cuts the whole injected tail, (2) purges any stray <script>
   that still carries an injected module, (3) appends exactly one fresh copy. */
const fs = require('fs');
const crypto = require('crypto');

const hook = fs.readFileSync('hook.html', 'utf8');
const tag = crypto.createHash('sha256').update(hook).digest('hex').slice(0, 12);

let h = fs.readFileSync('aura.html', 'utf8');

/* 1 — drop everything from the first marker to the end of the body */
const marker = '<script id="aura-engine-hook">';
let guard = 0;
while (h.indexOf(marker) >= 0 && guard++ < 5) {
  const start = h.indexOf(marker);
  const end = h.lastIndexOf('</body>');
  if (end <= start) break;
  h = h.slice(0, start) + h.slice(end);
}

/* 2 — purge stray copies of the injected modules that are outside the tail */
const OURS = /AURA VOICE \(wake word\)|AURA MULTIMODAL HUD|AURA SIRI MODE|AURA APP SHELL|AURA MOBILE FIX/;
h = h.replace(/<script[^>]*>[\s\S]*?<\/script[^>]*>/gi, function (block) {
  return OURS.test(block) ? '' : block;
});

/* 3 — stamp + append exactly one copy */
const meta = '<meta name="aura-build" content="' + tag + '">';
if (/<meta name="aura-build"[^>]*>/.test(h)) h = h.replace(/<meta name="aura-build"[^>]*>/, meta);
else h = h.replace(/<\/title>/, '</title>' + meta);

h = h.replace('</body>', hook + '</body>');
fs.writeFileSync('aura.html', h);

const count = (re) => (h.match(re) || []).length;
console.log('build tag', tag,
  '| engine', count(/<script id="aura-engine-hook">/g),
  '| voice', count(/AURA VOICE \(wake word\)/g),
  '| hud', count(/AURA MULTIMODAL HUD/g),
  '| meta', h.includes(meta));

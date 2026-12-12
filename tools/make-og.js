/* og-image — draws the AURA share card (1200x630) with headless Chrome.
 *
 * The card is HTML (tools/og-card.html), so the text stays crisp and the
 * layout is editable without an image library. Writes assets/og/aura-og.png,
 * and og-image.png in the root for the sites that expect that name.
 *
 * With no Chrome it prints SKIPPED and keeps the current image.
 *   node tools/make-og.js
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const CARD = path.join(__dirname, "og-card.html");
const OUT_DIR = path.join(ROOT, "assets", "og");
const OUT = path.join(OUT_DIR, "aura-og.png");
const ROOT_COPY = path.join(ROOT, "og-image.png");

const CHROMES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium"
].filter(Boolean);

const chrome = CHROMES.find((p) => { try { return fs.existsSync(p); } catch (e) { return false; } });
if (!chrome) {
  console.log("SKIPPED og-image (no Chrome found). Set CHROME_PATH to draw it.");
  process.exit(0);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const profile = path.join(os.tmpdir(), "aura-og-" + Date.now());
const fileUrl = "file:///" + CARD.replace(/\\/g, "/");

const run = spawnSync(chrome, [
  "--headless=new",
  "--disable-gpu",
  "--hide-scrollbars",
  "--force-device-scale-factor=1",
  "--user-data-dir=" + profile,
  "--window-size=1200,630",
  "--screenshot=" + OUT,
  fileUrl
], { encoding: "utf8", timeout: 120000 });

let ok = fs.existsSync(OUT) && fs.statSync(OUT).size > 20000;
if (ok) {
  const buf = fs.readFileSync(OUT);
  ok = buf.readUInt32BE(16) === 1200 && buf.readUInt32BE(20) === 630;
}
if (!ok) {
  console.log("FAILED og-image: Chrome wrote no 1200x630 PNG");
  console.log((run.stderr || "").split("\n").slice(-6).join("\n"));
  process.exit(1);
}

fs.copyFileSync(OUT, ROOT_COPY);
try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
console.log("og-image  " + path.relative(ROOT, OUT) + "  1200x630  " + Math.round(fs.statSync(OUT).size / 1024) + " KB");

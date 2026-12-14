/* Checks the AURA data lane without a browser: the .xlsx and .csv readers are taken
   straight out of hook.html, given a real ZIP (deflate-compressed, like Excel writes)
   and a real CSV, and their digest is asserted.
   Run from the repo root: node tools/data-lane-check.js */
"use strict";
const fs = require("fs");
const zlib = require("zlib");

let fails = 0;
function ok(name, cond) {
  if (cond) { console.log("ok   " + name); return; }
  console.log("FAIL " + name); fails++;
}

/* --- take the marked block out of hook.html ------------------------------------- */
const hook = fs.readFileSync("hook.html", "utf8");
const start = hook.indexOf("/* ===== AURA DATA LANE (start)");
const end = hook.indexOf("/* ===== AURA DATA LANE (end)");
if (start < 0 || end < 0 || end < start) {
  console.log("FAIL data lane block not found in hook.html");
  process.exit(1);
}
const src = hook.slice(start, end);
const api = new Function("window", src + "\nreturn { xlsxText, tableDigest, csvRows, toNum };")({});
ok("data lane block extracted (" + src.length + " chars)", src.length > 2000);

/* --- a tiny ZIP writer, so the test holds a file shaped like Excel's ------------ */
function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Int32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[i] = c;
    }
  }
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = (c >>> 8) ^ table[(c ^ buf[i]) & 0xff];
  return (c ^ -1) >>> 0;
}

function zip(entries) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const e of entries) {
    const raw = Buffer.from(e.data, "utf8");
    const packed = zlib.deflateRawSync(raw);
    const name = Buffer.from(e.name, "utf8");
    const crc = crc32(raw);

    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0, 6);
    lh.writeUInt16LE(8, 8);              /* deflate */
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(packed.length, 18);
    lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(name.length, 26);
    lh.writeUInt16LE(0, 28);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(packed.length, 20);
    ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE(offset, 42);

    locals.push(lh, name, packed);
    centrals.push(ch, name);
    offset += lh.length + name.length + packed.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, eocd]);
}

/* --- a workbook shaped like Excel writes one ------------------------------------ */
const strings = ["Date", "Region", "Units", "North", "South", "Notes"];
const sharedXml = "<sst>" + strings.map((s) => "<si><t>" + s + "</t></si>").join("") + "</sst>";
function cell(ref, t, v) {
  return '<c r="' + ref + '"' + (t ? ' t="' + t + '"' : "") + "><v>" + v + "</v></c>";
}
const sheetXml =
  '<worksheet><sheetData>' +
  '<row r="1">' + cell("A1", "s", 0) + cell("B1", "s", 1) + cell("C1", "s", 2) + cell("D1", "s", 5) + "</row>" +
  '<row r="2">' + cell("A2", "inlineStr", "") + '<c r="A2" t="inlineStr"><is><t>2026-01-03</t></is></c>' + cell("B2", "s", 3) + cell("C2", "", 10) + '<c r="D2" t="inlineStr"><is><t>ok</t></is></c></row>' +
  '<row r="3"><c r="A3" t="inlineStr"><is><t>2026-01-04</t></is></c>' + cell("B3", "s", 3) + cell("C3", "", 20) + "</row>" +
  '<row r="4"><c r="A4" t="inlineStr"><is><t>2026-01-05</t></is></c>' + cell("B4", "s", 4) + cell("C4", "", 30) + "</row>" +
  "</sheetData></worksheet>";

const book = zip([
  { name: "[Content_Types].xml", data: "<Types/>" },
  { name: "xl/workbook.xml", data: '<workbook><sheets><sheet name="Sales &amp; Leads" sheetId="1" r:id="rId1"/></sheets></workbook>' },
  { name: "xl/_rels/workbook.xml.rels", data: '<Relationships><Relationship Id="rId1" Type="http://x/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
  { name: "xl/sharedStrings.xml", data: sharedXml },
  { name: "xl/worksheets/sheet1.xml", data: sheetXml }
]);

/* a File stand-in: the page only ever calls arrayBuffer() and reads name */
const file = { name: "Q1 sales.xlsx", size: book.length, type: "", arrayBuffer: async () => book };

(async () => {
  let res = null, digest = "";
  try { res = await api.xlsxText(file); digest = (res && res.text) || ""; } catch (e) { digest = ""; console.log("   xlsxText threw: " + e.message); }
  ok("the rows come back for the preview and the CSV button", !!(res && res.rows && res.rows.length === 4 && res.cols === 4 && res.sheet === "Sales & Leads"));
  ok("xlsx digest is produced", digest.length > 100);
  ok("sheet name survives the &amp; escape", /Sales & Leads/.test(digest));
  ok("columns are named from the header row", /columns \(4\): Date \| Region \| Units \| Notes/.test(digest));
  ok("three data rows are counted", /rows with data: 3/.test(digest));
  ok("whole-file sum is real (10+20+30 = 60)", /sum 60\b/.test(digest));
  ok("mean is real (60/3 = 20)", /mean 20\b/.test(digest));
  ok("min and max are real", /min 10\b/.test(digest) && /max 30\b/.test(digest));
  ok("inline strings are read", /2026-01-03/.test(digest));
  ok("a category column ships its counts", /columns/.test(digest) && /North \(2\)/.test(digest));
  ok("group totals are summed over every row", /group totals \u2014 Region \u00d7 Units: North 30 \(2 rows\)/.test(digest));
  ok("group totals name the row count of each group", /\(2 rows\)/.test(digest) && /\(1 rows\)/.test(digest));
  ok("digest does not claim to list every row", /statistics above still cover every row|first 3 rows/.test(digest));

  /* --- CSV: quotes, a comma inside a value, and a semicolon file ---------------- */
  const csv = 'Rep,City,Amount,Note\n"Rao, A",Jaipur,"1,200","said ""ok"""\nBhatt,Delhi,300,\n';
  const rows = api.csvRows(csv);
  ok("csv rows split", rows.length === 3 && rows[1].length === 4);
  ok("a quoted comma stays one cell", rows[1][0] === "Rao, A" && rows[1][2] === "1,200");
  ok("a doubled quote is one quote", rows[1][3] === 'said "ok"');
  const csvDigest = api.tableDigest('file "a.csv"', rows);
  ok("csv sum reads 1,200 + 300 = 1500", /sum 1500\b/.test(csvDigest));

  const semi = api.csvRows("a;b\n1;2\n");
  ok("a semicolon file is detected", semi[0].length === 2 && semi[1][1] === "2");

  /* --- a title row above the header must not become the columns ----------------- */
  const titled = api.tableDigest("sheet x", [["Q1 Report"], ["Name", "Total"], ["a", "5"], ["b", "6"]]);
  ok("header is found below a title row", /columns \(2\): Name \| Total/.test(titled));
  ok("numbers after a title row still sum", /sum 11\b/.test(titled));

  /* --- money and percent text counts as a number ------------------------------- */
  ok("a rupee figure is numeric", api.toNum("₹99.50") === 99.5);
  ok("a percent is numeric", api.toNum("12%") === 12);
  ok("a word is not numeric", api.toNum("North") === null);

  /* --- an empty file must say so, not throw ------------------------------------ */
  ok("an empty table is reported", /no rows with data/.test(api.tableDigest("sheet y", [])));

  console.log(fails ? "\n" + fails + " check(s) failed" : "\ndata lane OK");
  process.exit(fails ? 1 : 0);
})();

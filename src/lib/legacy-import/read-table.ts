// Turns an uploaded legacy spreadsheet (.csv or .xlsx) into rows of text
// cells. No third-party parser: .xlsx is a zip of XML parts, and we only need
// the first worksheet's values.

import { inflateRawSync } from "node:zlib";

export type Table = string[][];

/** RFC 4180 CSV. Handles quoted fields, embedded quotes/newlines, CRLF and a BOM. */
export function parseCsv(text: string): Table {
  const rows: Table = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

// --- zip -------------------------------------------------------------------

function unzip(buf: Buffer): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  // End of central directory record: last 22+ bytes, signature 0x06054b50.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not a zip file");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("corrupt zip directory");
    const method = buf.readUInt16LE(p + 10);
    const compressedSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    const localNameLen = buf.readUInt16LE(localOffset + 26);
    const localExtraLen = buf.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + localNameLen + localExtraLen;
    const data = buf.subarray(start, start + compressedSize);
    if (method === 0) files.set(name, data);
    // Cap the inflated size so a tiny "zip bomb" can't exhaust memory.
    else if (method === 8) files.set(name, inflateRawSync(data, { maxOutputLength: MAX_INFLATED }));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

const MAX_INFLATED = 20 * 1024 * 1024;

// --- xlsx ------------------------------------------------------------------

function decodeXml(s: string): string {
  return s
    .replace(/_x([0-9A-Fa-f]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

/** Text of every <t> inside a string item, skipping phonetic runs. */
function itemText(xml: string): string {
  const clean = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
  return [...clean.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decodeXml(m[1])).join("");
}

function attr(tag: string, name: string): string | null {
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return m ? m[1] : null;
}

// Built-in number formats that are dates (ECMA-376 18.8.30).
const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57]);

function dateStyles(stylesXml: string | undefined): Set<number> {
  const out = new Set<number>();
  if (!stylesXml) return out;
  const custom = new Map<number, string>();
  for (const m of stylesXml.matchAll(/<numFmt\b[^>]*>/g)) {
    const id = Number(attr(m[0], "numFmtId"));
    custom.set(id, decodeXml(attr(m[0], "formatCode") ?? ""));
  }
  const xfs = stylesXml.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/);
  if (!xfs) return out;
  [...xfs[1].matchAll(/<xf\b[^>]*>/g)].forEach((m, index) => {
    const id = Number(attr(m[0], "numFmtId") ?? 0);
    const code = custom.get(id);
    // A custom format is a date if it has d/m/y outside quoted literals and brackets.
    const isDate =
      BUILTIN_DATE_FORMATS.has(id) ||
      (code != null && /[dmy]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, "")) && !/^[#0.,%\s]+$/.test(code));
    if (isDate) out.add(index);
  });
  return out;
}

function columnIndex(ref: string): number {
  const letters = ref.match(/^[A-Z]+/)?.[0] ?? "A";
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Excel serial day number to YYYY-MM-DD. */
export function excelSerialToIso(serial: number, date1904 = false): string {
  const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  return new Date(epoch + Math.floor(serial) * 86_400_000).toISOString().slice(0, 10);
}

function resolvePath(base: string, target: string): string {
  if (target.startsWith("/")) return target.slice(1);
  const parts = base.split("/").slice(0, -1);
  for (const seg of target.split("/")) {
    if (seg === "..") parts.pop();
    else if (seg !== ".") parts.push(seg);
  }
  return parts.join("/");
}

/** Values of the workbook's first worksheet. Date-formatted numbers come back as YYYY-MM-DD. */
export function parseXlsx(data: Uint8Array): Table {
  const files = unzip(Buffer.from(data));
  const read = (name: string) => files.get(name)?.toString("utf8");

  const workbook = read("xl/workbook.xml");
  if (!workbook) throw new Error("no workbook.xml");
  const date1904 = /<workbookPr\b[^>]*date1904="(1|true)"/.test(workbook);
  const firstSheet = workbook.match(/<sheet\b[^>]*>/)?.[0];
  const relId = firstSheet ? (attr(firstSheet, "r:id") ?? attr(firstSheet, "id")) : null;
  let sheetPath = "xl/worksheets/sheet1.xml";
  const rels = read("xl/_rels/workbook.xml.rels");
  if (relId && rels) {
    for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
      if (attr(m[0], "Id") === relId) sheetPath = resolvePath("xl/workbook.xml", attr(m[0], "Target") ?? "");
    }
  }
  const sheet = read(sheetPath);
  if (!sheet) throw new Error("first worksheet not found");

  const shared = [...(read("xl/sharedStrings.xml") ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => itemText(m[1]));
  const dates = dateStyles(read("xl/styles.xml"));

  const rows: Table = [];
  for (const rowMatch of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>|<row\b[^>]*\/>/g)) {
    const rowNumber = Number(attr(rowMatch[0].match(/<row\b[^>]*>/)![0], "r")) || rows.length + 1;
    const cells: string[] = [];
    for (const c of (rowMatch[1] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const tag = `<c${c[1]}>`;
      const body = c[2] ?? "";
      const ref = attr(tag, "r");
      const col = ref ? columnIndex(ref) : cells.length;
      const type = attr(tag, "t");
      const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let value = "";
      if (type === "s") value = v != null ? (shared[Number(v)] ?? "") : "";
      else if (type === "inlineStr") value = itemText(body);
      else if (type === "str" || type === "e") value = v != null ? decodeXml(v) : "";
      else if (type === "b") value = v === "1" ? "TRUE" : "FALSE";
      else if (v != null) {
        const n = Number(v);
        value = dates.has(Number(attr(tag, "s") ?? 0)) && Number.isFinite(n) ? excelSerialToIso(n, date1904) : v;
      }
      cells[col] = value;
    }
    rows[rowNumber - 1] = Array.from(cells, (x) => x ?? "");
  }
  return Array.from(rows, (r) => r ?? []);
}

/** Pick a parser from the file name, falling back to sniffing the zip signature. */
export function readTable(fileName: string, data: Uint8Array): Table {
  const isZip = data.length > 3 && data[0] === 0x50 && data[1] === 0x4b;
  if (/\.xlsx$/i.test(fileName) || isZip) return parseXlsx(data);
  if (/\.xls$/i.test(fileName)) throw new Error("Old .xls files aren't supported. Save the sheet as .xlsx or .csv.");
  return parseCsv(new TextDecoder("utf-8").decode(data));
}

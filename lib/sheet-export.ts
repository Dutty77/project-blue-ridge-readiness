import ExcelJS from "exceljs";
import { SECTION_ORDER, SHEET_COLUMNS, type SheetModel, type SheetRow, type UploadRow } from "@/lib/sheet-model";
import type { Sheet } from "@/lib/xlsx";
import { toCsv } from "@/lib/xlsx";

const WIDTHS = [14, 13, 30, 46, 30, 9, 9, 10, 10, 22, 40];
const rowCells = (r: SheetRow) => [r.key, r.section, r.category, r.item, r.unit, r.target, r.have, r.need, r.price, r.store, r.notes];

export async function buildEditableXlsx(model: SheetModel, legacy: Sheet[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Project Blue Ridge Readiness";
  wb.created = new Date();
  const readme = wb.addWorksheet("Read me");
  readme.columns = [{ width: 110 }];
  const stamp = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", dateStyle: "long", timeStyle: "short" }).format(new Date());
  [
    `${model.name}: inventory from Project Blue Ridge Readiness, ${stamp} (Eastern)`,
    "",
    "How to change your inventory in this spreadsheet:",
    "1. Change the Have column (how many you have). On the Weekly sheet use 1 for bought and 0 for not yet.",
    "2. You can also change Notes and Price. Other columns are for reading; changes there are ignored.",
    "3. To add something new, type it on a blank row at the bottom of a sheet (Item, Have, and Unit if you like). Leave the first column empty.",
    "4. Save the file, then in the app open Inventory → Spreadsheet → Upload spreadsheet. You'll see every change before anything is saved.",
    "",
    "Please don't edit or delete the hidden first column (Key). It tells the app which item each row is.",
    "Logged jars and meat are shown for reference; change those in the app.",
    "Works with Excel, Google Sheets (File → Import, then File → Download → .xlsx) and Numbers (export as .xlsx), or save a sheet as CSV.",
  ].forEach((line, i) => {
    const row = readme.addRow([line]);
    if (i === 0) row.font = { bold: true, size: 14 };
  });

  for (const section of SECTION_ORDER) {
    const rows = model.rows.filter((r) => r.section === section);
    if (!rows.length) continue;
    const ws = wb.addWorksheet(section, { views: [{ state: "frozen", ySplit: 1, xSplit: 0 }] });
    ws.columns = SHEET_COLUMNS.map((header, i) => ({ header, key: header, width: WIDTHS[i], hidden: i === 0 }));
    const head = ws.getRow(1);
    head.font = { bold: true };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE9DFC8" } };
    for (const r of rows) {
      const row = ws.addRow(rowCells(r));
      if (r.mode === "info") row.font = { color: { argb: "FF666666" }, italic: true };
    }
    // a few blank rows ready for additions
    const last = rows.length + 1;
    const end = last + 200;
    for (const col of ["G", "I"]) {
      for (let i = 2; i <= end; i++) {
        ws.getCell(`${col}${i}`).dataValidation = {
          type: "decimal", operator: "between", allowBlank: true, formulae: [0, 100000], showErrorMessage: true,
          errorTitle: "Numbers only", error: col === "G" ? "Have must be a number (0 or more)." : "Price must be a number like 12.50.",
        };
      }
    }
    for (let i = 2; i <= last; i++) {
      ws.getCell(`I${i}`).numFmt = "$#,##0.00";
      for (const c of ["G", "I", "K"]) ws.getCell(`${c}${i}`).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFBEA" } };
    }
  }

  for (const sheet of legacy) {
    if (sheet.name === "Inventory") continue;
    const ws = wb.addWorksheet(`${sheet.name} (read only)`.slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });
    sheet.rows.forEach((cells) => ws.addRow(cells.map((c) => (c === undefined ? null : c))));
    ws.getRow(1).font = { bold: true };
    (sheet.widths ?? []).forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function buildEditableCsv(model: SheetModel): string {
  const rows: Array<Array<string | number | null>> = [[...SHEET_COLUMNS]];
  for (const section of SECTION_ORDER) for (const r of model.rows) if (r.section === section) rows.push(rowCells(r));
  return "\ufeff" + toCsv(rows);
}

/* ---------- reading an uploaded file ---------- */
const SKIP_SHEETS = /read me|read only|purchases|added items|removed/i;

function headerMap(values: unknown[]): Map<number, string> | null {
  const map = new Map<number, string>();
  values.forEach((v, i) => { const t = String(v ?? "").trim().toLowerCase(); if (t) map.set(i, t); });
  const names = new Set(map.values());
  return names.has("item") && names.has("have") ? map : null;
}

export async function readUploadXlsx(buf: ArrayBuffer): Promise<UploadRow[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const out: UploadRow[] = [];
  wb.eachSheet((ws) => {
    if (SKIP_SHEETS.test(ws.name)) return;
    let header: Map<number, string> | null = null;
    ws.eachRow({ includeEmpty: false }, (row, n) => {
      const values = (row.values as unknown[]).slice(1);
      if (!header) { header = headerMap(values); return; }
      const cells: Record<string, unknown> = {};
      header.forEach((name, i) => { cells[name] = values[i]; });
      out.push({ sheet: ws.name, row: n, cells });
    });
  });
  return out;
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const s = text.replace(/^\ufeff/, "");
  const first = s.split(/\r?\n/, 1)[0] ?? "";
  const count = (c: string) => first.split(c).length - 1;
  const delim = count("\t") > count(",") ? "\t" : count(";") > count(",") ? ";" : ",";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export function readUploadCsv(text: string): UploadRow[] {
  const rows = parseCsv(text);
  const out: UploadRow[] = [];
  let header: Map<number, string> | null = null;
  rows.forEach((values, idx) => {
    if (!header) { header = headerMap(values); return; }
    if (values.every((v) => !v.trim())) return;
    const cells: Record<string, unknown> = {};
    header.forEach((name, i) => { cells[name] = values[i]; });
    out.push({ sheet: String(cells.section || "CSV"), row: idx + 1, cells });
  });
  return out;
}

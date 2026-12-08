import { NextResponse } from "next/server";
import { householdById } from "@/lib/households";
import { memberFromRequest } from "@/lib/session";
import { buildSheetModel, planUpload } from "@/lib/sheet-model";
import { readUploadCsv, readUploadXlsx } from "@/lib/sheet-export";

/** POST multipart { file }: reads an edited inventory spreadsheet and returns the changes it would make.
 *  Nothing is saved here; the page applies the plan through the normal progress, notes and additions APIs. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!householdById(id)) return NextResponse.json({ error: "Unknown household." }, { status: 404 });
  const member = await memberFromRequest(request);
  if (!member || member.householdId !== id) return NextResponse.json({ error: "Sign in to this household first." }, { status: 401 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") return NextResponse.json({ error: "Choose a spreadsheet file (.xlsx or .csv)." }, { status: 400 });
  if (file.size > 8 * 1024 * 1024) return NextResponse.json({ error: "That file is too big (8 MB at most)." }, { status: 413 });
  const name = (file as File).name?.toLowerCase() ?? "";
  const buf = await file.arrayBuffer();
  const head = new Uint8Array(buf.slice(0, 4));
  const isZip = head[0] === 0x50 && head[1] === 0x4b;
  let rows;
  try {
    if (isZip) rows = await readUploadXlsx(buf);
    else if (name.endsWith(".xls") || name.endsWith(".numbers") || name.endsWith(".ods")) {
      return NextResponse.json({ error: "Save it as .xlsx (Excel Workbook) or .csv first, then upload again." }, { status: 400 });
    } else rows = readUploadCsv(new TextDecoder().decode(buf));
  } catch {
    return NextResponse.json({ error: "That file couldn't be read. Save it as .xlsx or .csv and try again." }, { status: 400 });
  }
  if (!rows.length) return NextResponse.json({ error: "No rows found. Keep the header row (Key, Section, Category, Item, Unit, Target, Have…) at the top of each sheet." }, { status: 400 });
  const model = await buildSheetModel(id);
  if (!model) return NextResponse.json({ error: "Unknown household." }, { status: 404 });
  const plan = planUpload(model, rows);
  return NextResponse.json({ ok: true, rows: rows.length, ...plan });
}

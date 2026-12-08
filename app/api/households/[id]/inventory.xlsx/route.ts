import { householdById } from "@/lib/households";
import { inventorySheets } from "@/lib/inventory-sheet";
import { canReadSheet } from "@/lib/sheet-access";
import { featureResponse } from "@/lib/entitlements";
import { buildSheetModel } from "@/lib/sheet-model";
import { buildEditableXlsx } from "@/lib/sheet-export";
import { buildXlsx } from "@/lib/xlsx";

/** Editable workbook: Read me, one sheet per section (hidden Key column), plus read-only history sheets.
 *  ?format=classic gives the older single Inventory sheet. */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!(await canReadSheet(request, id))) return new Response("Sign in to this household first.", { status: 401 });
  const locked = await featureResponse(id, "spreadsheet");
  if (locked) return locked;
  const sheets = await inventorySheets(id);
  if (!sheets) return new Response("Unknown household.", { status: 404 });
  const name = (householdById(id)?.name ?? id).replace(/[^\w]+/g, "-");
  const stamp = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  const classic = new URL(request.url).searchParams.get("format") === "classic";
  let body: Uint8Array;
  if (classic) body = new Uint8Array(buildXlsx(sheets));
  else {
    const model = await buildSheetModel(id);
    if (!model) return new Response("Unknown household.", { status: 404 });
    body = new Uint8Array(await buildEditableXlsx(model, sheets));
  }
  return new Response(body as unknown as BodyInit, {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="inventory-${name}-${stamp}.xlsx"`,
      "cache-control": "private, no-store",
    },
  });
}

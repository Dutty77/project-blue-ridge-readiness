import { householdById } from "@/lib/households";
import { inventorySheets } from "@/lib/inventory-sheet";
import { canReadSheet } from "@/lib/sheet-access";
import { featureResponse } from "@/lib/entitlements";
import { toCsv } from "@/lib/xlsx";
import { buildSheetModel } from "@/lib/sheet-model";
import { buildEditableCsv } from "@/lib/sheet-export";

/** ?sheet=inventory (default) | purchases | added | removed | edit (every section, same columns as the editable workbook) */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!(await canReadSheet(request, id))) return new Response("Sign in to this household first.", { status: 401 });
  const locked = await featureResponse(id, "spreadsheet");
  if (locked) return locked;
  const sheets = await inventorySheets(id);
  if (!sheets) return new Response("Unknown household.", { status: 404 });
  const which = new URL(request.url).searchParams.get("sheet") ?? "inventory";
  if (which === "edit") {
    const model = await buildSheetModel(id);
    if (!model) return new Response("Unknown household.", { status: 404 });
    const n = (householdById(id)?.name ?? id).replace(/[^\w]+/g, "-");
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
    return new Response(buildEditableCsv(model), {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="inventory-${n}-${day}.csv"`, "cache-control": "private, no-store" },
    });
  }
  const sheet = which === "purchases" ? sheets[1] : which === "added" ? sheets[2] : which === "removed" ? sheets[3] : sheets[0];
  const name = (householdById(id)?.name ?? id).replace(/[^\w]+/g, "-");
  const stamp = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  return new Response("\ufeff" + toCsv(sheet.rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${which}-${name}-${stamp}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}

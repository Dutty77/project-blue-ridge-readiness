import { withSeedAnswers } from "@/lib/seed-answers";
import { getStore } from "@/lib/db";
import { buildCatalog, readDefense, readPower } from "@/lib/catalog";
import { loadHouseholdBundle } from "@/lib/households";
import { resolveDefense, type DefenseFile } from "@/lib/defense";
import { resolvePower, type PowerFile } from "@/lib/power";
import { PURCHASE_COLUMNS, rowToPurchase } from "@/lib/purchases";
import { ADDITION_COLUMNS, rowToAddition } from "@/lib/additions";
import type { Cell, Sheet } from "@/lib/xlsx";
import { listHidden } from "@/lib/hidden";

const LIST_LABEL: Record<string, string> = {
  food: "Food",
  dogfood: "Dog food",
  health: "Health & Medicine",
  doghealth: "Dog health",
  gear: "Gear",
  power: "Power",
  defense: "Hunting & Defense",
  livestock: "Livestock",
  seedbank: "Garden seeds & plants",
};

const day = (ms: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));

export async function profileAnswers(householdId: string): Promise<Record<string, unknown>> {
  const store = await getStore();
  const row = await store.get("SELECT data, updated_at FROM profiles WHERE household_id = ?", [householdId]);
  let stored: Record<string, unknown> = {};
  if (row) {
    try {
      const parsed = JSON.parse(String(row.data)) as { answers?: Record<string, unknown> };
      if (parsed.answers && typeof parsed.answers === "object") stored = parsed.answers;
    } catch {
      stored = {};
    }
  }
  return withSeedAnswers(householdId, stored, row?.updated_at ? Number(row.updated_at) : null);
}

export async function inventorySheets(householdId: string): Promise<Sheet[] | null> {
  const bundle = await loadHouseholdBundle(householdId);
  if (!bundle) return null;
  const store = await getStore();
  const marks = await store.all("SELECT key, kind, value FROM marks WHERE household_id = ?", [householdId]);
  const markMap = new Map(marks.map((m) => [String(m.key), m]));
  const purchases = (await store.all(`SELECT ${PURCHASE_COLUMNS} FROM purchases WHERE household_id = ? ORDER BY purchased_at DESC`, [householdId])).map(rowToPurchase);
  const additions = (await store.all(`SELECT ${ADDITION_COLUMNS} FROM additions WHERE household_id = ? ORDER BY created_at DESC`, [householdId])).map(rowToAddition);
  const lastBought = new Map<string, (typeof purchases)[number]>();
  for (const p of purchases) if (p.itemKey && !lastBought.has(p.itemKey)) lastBought.set(p.itemKey, p);

  const hiddenList = await listHidden(householdId, store).catch(() => []);
  const hidden = new Map(hiddenList.map((h) => [h.key, h]));
  const catalogNames = new Map<string, { name: string; list: string; section?: string }>();

  const answers = await profileAnswers(householdId);
  const power = resolvePower(readPower() as unknown as PowerFile, householdId, answers);
  const powerSkip = new Set(power.items.filter((i) => i.fit === "no" || i.dupOf || (i.isAlternative && !i.owned)).map((i) => `power:${i.key}`));

  const defense = resolveDefense(readDefense() as unknown as DefenseFile, householdId, answers);
  const defenseKeep = new Set(defense.items.filter((i) => i.fit !== "no" && !i.dupOf && !(i.isAlternative && !i.owned) && (!i.optional || defense.systemsOn)).map((i) => `defense:${i.key}`));
  const inventory: Cell[][] = [["Category", "Item", "Needed qty", "Have qty", "Status", "Last bought", "Price paid", "Store", "Key"]];
  for (const entry of buildCatalog(bundle)) {
    catalogNames.set(entry.key, { name: entry.name, list: entry.list, section: entry.section });
    // "Don't need" items go on the Removed sheet instead
    if (hidden.has(entry.key)) continue;
    const mark = markMap.get(entry.key);
    let haveQty: number;
    if (entry.kind === "have") haveQty = mark && mark.kind === "have" ? Number(mark.value) || 0 : 0;
    else {
      const countMark = markMap.get(`${entry.key}:n`);
      const count = countMark && countMark.kind === "have" ? Number(countMark.value) || 0 : 0;
      const checked = mark && String(mark.value) === "1" ? 1 : 0;
      haveQty = checked ? Math.max(1, count) : count;
    }
    if (powerSkip.has(entry.key) && !haveQty) continue;
    if (entry.list === "defense" && !defenseKeep.has(entry.key) && !haveQty) continue;
    const needed = entry.kind === "have" ? entry.target ?? null : 1;
    const status = haveQty <= 0 ? "Need" : needed && haveQty < needed ? "Partly" : "Have";
    const last = lastBought.get(entry.key);
    inventory.push([
      `${LIST_LABEL[entry.list] ?? entry.list}${entry.section && entry.section !== LIST_LABEL[entry.list] ? ` · ${entry.section}` : ""}`,
      entry.name,
      needed,
      haveQty,
      status,
      last ? day(last.at) : null,
      last?.price ?? null,
      last?.store || null,
      entry.key,
    ]);
  }
  for (const a of additions.filter((x) => x.status !== "matched")) {
    const last = purchases.find((p) => p.additionId === a.id);
    inventory.push([
      "My Additions",
      a.name || "Photo item (to sort)",
      null,
      a.qty,
      a.status === "needs_sorting" ? "To sort" : "Have",
      day(a.at),
      last?.price ?? null,
      last?.store || null,
      `addition:${a.id}`,
    ]);
  }

  const purchaseRows: Cell[][] = [["Date", "Item", "Qty", "Unit", "Price", "Store", "In store / online", "Location", "From", "By", "Key", "Deal id"]];
  for (const p of purchases) {
    purchaseRows.push([day(p.at), p.itemName, p.qty, p.unit || null, p.price, p.store || null, p.channel === "online" ? "Online" : p.channel === "in_store" ? "In store" : null, p.location || null, p.source, p.by || null, p.itemKey, p.dealId]);
  }
  const addedRows: Cell[][] = [["Date", "Item", "Qty", "Unit", "Category", "Status", "Matched to", "Note", "By", "Has photo", "From", "Price", "Store", "Please confirm"]];
  for (const a of additions) {
    addedRows.push([day(a.at), a.name || "Photo item (to sort)", a.qty, a.unit || null, a.category || null, a.status === "matched" ? "Matched" : a.status === "needs_sorting" ? "To sort" : "My Additions", a.matchedName, a.note || a.sortNote || null, a.by || null, a.hasPhoto ? "yes" : "no", a.receiptId ? "Receipt" : "Added", a.price, a.store || null, a.flagged ? "yes" : null]);
  }
  const removedRows: Cell[][] = [["Category", "Item", "Removed", "Removed by", "Key"]];
  for (const h of hiddenList) {
    const c = catalogNames.get(h.key);
    const list = h.key.split(":")[0];
    removedRows.push([
      `${LIST_LABEL[c?.list ?? list] ?? list}${c?.section && c.section !== LIST_LABEL[c?.list ?? list] ? ` · ${c.section}` : ""}`,
      c?.name ?? h.name ?? h.key,
      day(h.at),
      h.by,
      h.key,
    ]);
  }
  return [
    { name: "Inventory", rows: inventory, widths: [34, 48, 11, 10, 9, 12, 11, 22, 16] },
    { name: "Purchases", rows: purchaseRows, widths: [12, 44, 7, 10, 9, 22, 14, 26, 10, 14, 16, 26] },
    { name: "Added items", rows: addedRows, widths: [12, 40, 7, 10, 14, 13, 36, 36, 14, 10, 10, 9, 20, 10] },
    { name: "Removed", rows: removedRows, widths: [34, 48, 12, 14, 16] },
  ];
}

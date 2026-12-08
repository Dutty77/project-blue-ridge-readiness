import { idempotent } from "@/lib/idempotency";
import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { getStore } from "@/lib/db";
import { PHOTO_MAX_BYTES } from "@/lib/photo-size";
import { memberFromRequest } from "@/lib/session";
import { authorizeHousehold } from "@/lib/tenant";
import { limitResponse } from "@/lib/entitlements";
import { ADDITION_COLUMNS, applyAllocation, applyMatch, catalogFor, getAddition, matchItem, revertMatch, rowToAddition, type JarStored, type MeatStored } from "@/lib/additions";
import { cleanJar, cleanMeat, planJar, planMeat } from "@/lib/stock";
import { sizeByFlOz } from "@/lib/jars";
import { ADD_CATEGORIES } from "@/lib/catalog";
import { logPurchase, parseMoney } from "@/lib/purchases";

type Ctx = { params: Promise<{ id: string }> };

async function guard(request: Request, id: string, mode: "read" | "write") {
  const access = await authorizeHousehold(request, id, mode);
  if (!access.ok) return { error: access.response };
  return { member: access.member };
}

function safeJson(text: string): unknown {
  try { return JSON.parse(text); } catch { return null; }
}

export async function GET(request: Request, context: Ctx) {
  const { id } = await context.params;
  const g = await guard(request, id, "read");
  if (g.error) return g.error;
  const store = await getStore();
  const rows = await store.all(`SELECT ${ADDITION_COLUMNS} FROM additions WHERE household_id = ? ORDER BY created_at DESC`, [id]);
  return NextResponse.json({ additions: rows.map(rowToAddition), categories: ADD_CATEGORIES });
}

async function POST_impl(request: Request, context: Ctx) {
  const { id } = await context.params;
  const g = await guard(request, id, "write");
  if (g.error) return g.error;
  const limited = await limitResponse(id, "additions");
  if (limited) return limited;
  const member = g.member!;
  const form = await request.formData();
  const name = String(form.get("name") ?? "").trim().slice(0, 160);
  const qtyRaw = Number(String(form.get("qty") ?? "1"));
  const qty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.min(qtyRaw, 100000) : 1;
  const unit = String(form.get("unit") ?? "").trim().slice(0, 40);
  const categoryRaw = String(form.get("category") ?? "unsure");
  const category = ADD_CATEGORIES.some((c) => c.value === categoryRaw) ? categoryRaw : "unsure";
  const note = String(form.get("note") ?? "").trim().slice(0, 500);
  const file = form.get("file");
  const hasFile = file instanceof File && file.size > 0;
  if (!name && !hasFile) return NextResponse.json({ error: "Type a name or add a photo." }, { status: 400 });
  if (hasFile && file.size > PHOTO_MAX_BYTES) {
    return NextResponse.json({ error: "That photo is over 300 KB. Take it again a little closer." }, { status: 400 });
  }
  const image = hasFile ? Buffer.from(await file.arrayBuffer()).toString("base64") : null;
  const store = await getStore();
  const now = Date.now();
  const addId = randomBytes(12).toString("hex");

  const jarRaw = form.get("jar");
  const meatRaw = form.get("meat");
  if (typeof jarRaw === "string" && jarRaw) {
    const parsed = cleanJar(safeJson(jarRaw));
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    if (!name) return NextResponse.json({ error: "Type what is in the jars." }, { status: 400 });
    const plan = await planJar(id, name, parsed, String(form.get("matchKey") ?? "") || null);
    const counted = !!(plan.entry && plan.result.ok && plan.result.packs !== null);
    const applied = counted ? Math.max(0.01, plan.result.packs as number) : parsed.count;
    let message: string;
    if (counted && plan.entry) {
      message = await applyMatch(store, id, plan.entry, applied, member.id, member.username);
      message = `${plan.result.display}. ${message}`;
    } else if (plan.entry && plan.result.needs) {
      message = `Saved ${plan.result.jarText}, but it is not counted yet. ${plan.result.note}`;
    } else {
      message = `Saved ${plan.result.jarText} of “${name}” to My Additions. It is not on your plan, so it is not counted toward a plan item.`;
    }
    const stored: JarStored = { input: parsed, result: plan.result, counted };
    const unitText = `${sizeByFlOz(parsed.sizeFlOz)?.name ?? parsed.sizeFlOz} jars`;
    await store.run(
      `INSERT INTO additions (id, household_id, username, name, qty, unit, category, note, status, matched_key, matched_name, matched_list, sort_note, created_at, updated_at, price, store, flagged, source, jar_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, NULL, NULL, 0, 'jar', ?)`,
      [addId, id, member.username, name, applied, unitText, "food", note, counted ? "matched" : "added", counted ? plan.entry!.key : null, counted ? plan.entry!.name : null, counted ? plan.entry!.list : null, now, now, JSON.stringify(stored)],
    );
    await logPurchase(store, { householdId: id, username: member.username, itemKey: counted ? plan.entry!.key : null, itemName: counted ? plan.entry!.name : name, qty: parsed.count, unit: unitText, price: null, store: null, source: "add", additionId: addId, markKey: counted ? plan.entry!.key : null });
    return NextResponse.json({ addition: await getAddition(addId), message });
  }
  if (typeof meatRaw === "string" && meatRaw) {
    const parsed = cleanMeat(safeJson(meatRaw));
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const plan = await planMeat(id, parsed);
    if (!plan.result.ok) return NextResponse.json({ error: plan.result.problem }, { status: 400 });
    const counted = plan.alloc.length > 0;
    if (counted) await applyAllocation(store, id, plan.alloc, member.id, member.username);
    const stored: MeatStored = {
      input: parsed,
      result: { lb: plan.result.lb, creditLb: plan.result.creditLb, creditNote: plan.result.creditNote, label: plan.result.label, storageLabel: plan.result.storageLabel, typeLabel: plan.result.typeLabel, atRisk: plan.result.atRisk },
      alloc: plan.alloc, counted,
    };
    await store.run(
      `INSERT INTO additions (id, household_id, username, name, qty, unit, category, note, status, matched_key, matched_name, matched_list, sort_note, created_at, updated_at, price, store, flagged, source, meat_json)
       VALUES (?, ?, ?, ?, ?, 'lb', 'meat', ?, 'added', NULL, NULL, NULL, '', ?, ?, NULL, NULL, 0, 'meat', ?)`,
      [addId, id, member.username, plan.result.label, plan.result.lb, note, now, now, JSON.stringify(stored)],
    );
    await logPurchase(store, { householdId: id, username: member.username, itemKey: plan.alloc[0]?.key ?? null, itemName: plan.result.label, qty: plan.result.lb, unit: "lb", price: null, store: null, source: "add", additionId: addId, markKey: plan.alloc[0]?.key ?? null });
    const where = counted ? ` Counted ${Math.round(plan.result.creditLb * 10) / 10} lb toward your protein plan.` : " Your plan has no canned meat line to count it on, so it is saved but not counted.";
    return NextResponse.json({ addition: await getAddition(addId), message: `Saved ${plan.result.label}.${where}` });
  }

  let status: "matched" | "added" | "needs_sorting" = "added";
  let message = "Saved to My Additions.";
  let matched: { key: string; name: string; list: string } | null = null;
  if (!name) {
    status = "needs_sorting";
    message = "Photo saved. We'll sort it onto the right list tonight.";
  } else if (form.get("noMatch") !== "1") {
    const entry = matchItem(await catalogFor(id), name, category);
    if (entry) {
      status = "matched";
      matched = { key: entry.key, name: entry.name, list: entry.list };
      message = await applyMatch(store, id, entry, qty, member.id, member.username);
    }
  }
  const price = parseMoney(form.get("price"));
  const storeName = String(form.get("store") ?? "").trim().slice(0, 80) || null;
  await store.run(
    `INSERT INTO additions (id, household_id, username, name, qty, unit, category, note, status, matched_key, matched_name, matched_list, sort_note, mime, image_base64, created_at, updated_at, price, store, flagged, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, 0, ?)`,
    [addId, id, member.username, name, qty, unit, category, note, status, matched?.key ?? null, matched?.name ?? null, matched?.list ?? null, image ? "image/jpeg" : null, image, now, now, price, storeName, image ? "snap" : "type"],
  );
  await logPurchase(store, {
    householdId: id,
    username: member.username,
    itemKey: matched?.key ?? null,
    itemName: matched?.name ?? (name || "Photo item (to sort)"),
    qty,
    unit,
    price,
    store: storeName,
    source: "add",
    additionId: addId,
    markKey: matched?.key ?? null,
  });
  return NextResponse.json({ addition: await getAddition(addId), message });
}

async function DELETE_impl(request: Request, context: Ctx) {
  const { id } = await context.params;
  const g = await guard(request, id, "write");
  if (g.error) return g.error;
  const addId = new URL(request.url).searchParams.get("id") ?? "";
  const addition = await getAddition(addId);
  if (!addition || addition.householdId !== id) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const store = await getStore();
  await revertMatch(store, addition, g.member!.username);
  await store.run("DELETE FROM additions WHERE id = ? AND household_id = ?", [addId, id]);
  await store.run("DELETE FROM purchases WHERE addition_id = ? AND household_id = ?", [addId, id]);
  return NextResponse.json({ ok: true });
}

/**
 * PATCH {id, name?, qty?, category?, confirm?}  Fix one logged item.
 * Reverses its old list change, then re-applies with the new values. confirm=true clears "Please confirm".
 */
async function PATCH_impl(request: Request, context: Ctx) {
  const { id } = await context.params;
  const g = await guard(request, id, "write");
  if (g.error) return g.error;
  const member = g.member!;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const addition = await getAddition(String(body.id ?? ""));
  if (!addition || addition.householdId !== id) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const store = await getStore();
  if (addition.jar && body.jar) {
    const parsed = cleanJar(body.jar);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const jname = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 160) : addition.name;
    await revertMatch(store, addition, member.username);
    const plan = await planJar(id, jname, parsed, addition.matchedKey);
    const counted = !!(plan.entry && plan.result.ok && plan.result.packs !== null);
    const applied = counted ? Math.max(0.01, plan.result.packs as number) : parsed.count;
    const message = counted && plan.entry ? `${plan.result.display}. ${await applyMatch(store, id, plan.entry, applied, member.id, member.username)}` : `Saved ${plan.result.jarText}. ${plan.result.note || "Not counted toward a plan item."}`;
    const unitText = `${sizeByFlOz(parsed.sizeFlOz)?.name ?? parsed.sizeFlOz} jars`;
    const stored: JarStored = { input: parsed, result: plan.result, counted };
    await store.run(
      `UPDATE additions SET name = ?, qty = ?, unit = ?, status = ?, matched_key = ?, matched_name = ?, matched_list = ?, flagged = 0, jar_json = ?, updated_at = ? WHERE id = ?`,
      [jname, applied, unitText, counted ? "matched" : "added", counted ? plan.entry!.key : null, counted ? plan.entry!.name : null, counted ? plan.entry!.list : null, JSON.stringify(stored), Date.now(), addition.id],
    );
    await store.run("UPDATE purchases SET item_key = ?, item_name = ?, qty = ?, unit = ?, mark_key = ? WHERE addition_id = ?", [counted ? plan.entry!.key : null, counted ? plan.entry!.name : jname, parsed.count, unitText, counted ? plan.entry!.key : null, addition.id]);
    return NextResponse.json({ addition: await getAddition(addition.id), message });
  }
  if (addition.meat && body.meat) {
    const parsed = cleanMeat(body.meat);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const plan = await planMeat(id, parsed);
    if (!plan.result.ok) return NextResponse.json({ error: plan.result.problem }, { status: 400 });
    await revertMatch(store, addition, member.username);
    const counted = plan.alloc.length > 0;
    if (counted) await applyAllocation(store, id, plan.alloc, member.id, member.username);
    const stored: MeatStored = {
      input: parsed,
      result: { lb: plan.result.lb, creditLb: plan.result.creditLb, creditNote: plan.result.creditNote, label: plan.result.label, storageLabel: plan.result.storageLabel, typeLabel: plan.result.typeLabel, atRisk: plan.result.atRisk },
      alloc: plan.alloc, counted,
    };
    await store.run("UPDATE additions SET name = ?, qty = ?, meat_json = ?, flagged = 0, updated_at = ? WHERE id = ?", [plan.result.label, plan.result.lb, JSON.stringify(stored), Date.now(), addition.id]);
    await store.run("UPDATE purchases SET item_key = ?, item_name = ?, qty = ?, mark_key = ? WHERE addition_id = ?", [plan.alloc[0]?.key ?? null, plan.result.label, plan.result.lb, plan.alloc[0]?.key ?? null, addition.id]);
    return NextResponse.json({ addition: await getAddition(addition.id), message: `Updated. ${plan.result.label}.` });
  }
  const name = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 160) : addition.name;
  const qtyRaw = Number(body.qty ?? addition.qty);
  const qty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.min(qtyRaw, 100000) : addition.qty;
  const category = typeof body.category === "string" && ADD_CATEGORIES.some((c) => c.value === body.category) ? body.category : addition.category;
  const changed = name !== addition.name || qty !== addition.qty || category !== addition.category;
  let message = "Thanks, marked as checked.";
  let entry: Awaited<ReturnType<typeof catalogFor>>[number] | null = null;
  let status = addition.status;
  if (changed && addition.status !== "needs_sorting") {
    await revertMatch(store, addition, member.username);
    const catalog = await catalogFor(id);
    if (addition.matchedKey && name === addition.name && category === addition.category) {
      entry = catalog.find((e) => e.key === addition.matchedKey) ?? null;
    } else {
      entry = matchItem(catalog, name, category);
    }
    status = entry ? "matched" : "added";
    message = entry ? await applyMatch(store, id, entry, qty, member.id, member.username) : `Saved “${name}” to My Additions.`;
  } else if (changed) {
    message = "Saved. We'll sort it onto the right list.";
  }
  const matchedKey = changed && addition.status !== "needs_sorting" ? entry?.key ?? null : addition.matchedKey;
  const matchedName = changed && addition.status !== "needs_sorting" ? entry?.name ?? null : addition.matchedName;
  const matchedList = changed && addition.status !== "needs_sorting" ? entry?.list ?? null : addition.matchedList;
  await store.run(
    `UPDATE additions SET name = ?, qty = ?, category = ?, status = ?, matched_key = ?, matched_name = ?, matched_list = ?, flagged = 0, sort_note = ?, updated_at = ? WHERE id = ?`,
    [name, qty, category, status, matchedKey, matchedName, matchedList, `${addition.sortNote ? `${addition.sortNote}. ` : ""}Fixed by ${member.username}`.slice(0, 500), Date.now(), addition.id],
  );
  await store.run(
    "UPDATE purchases SET item_key = ?, item_name = ?, qty = ?, mark_key = ? WHERE addition_id = ?",
    [matchedKey, matchedName ?? name, qty, matchedKey, addition.id],
  );
  return NextResponse.json({ addition: await getAddition(addition.id), message });
}

export async function POST(request: Request, context: Ctx) {
  const { id } = (await context.params) as { id: string };
  const member = await memberFromRequest(request);
  if (!member || member.householdId !== id) return POST_impl(request, context);
  return idempotent(request, id, () => POST_impl(request, context));
}

export async function DELETE(request: Request, context: Ctx) {
  const { id } = (await context.params) as { id: string };
  const member = await memberFromRequest(request);
  if (!member || member.householdId !== id) return DELETE_impl(request, context);
  return idempotent(request, id, () => DELETE_impl(request, context));
}

export async function PATCH(request: Request, context: Ctx) {
  const { id } = (await context.params) as { id: string };
  const member = await memberFromRequest(request);
  if (!member || member.householdId !== id) return PATCH_impl(request, context);
  return idempotent(request, id, () => PATCH_impl(request, context));
}

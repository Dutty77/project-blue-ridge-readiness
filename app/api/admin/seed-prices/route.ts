import { NextResponse } from "next/server";
import { ownerOrDeny } from "@/lib/admin";
import { readSeedBank } from "@/lib/seed-bank";
import { deleteSeedPrices, listSeedPrices, normalizeSeedPrice, seedCatalogForPrices, upsertSeedPrices, type SeedPriceRow } from "@/lib/seed-prices";


const noBank = () => NextResponse.json({ error: "Seed Bank data is not loaded." }, { status: 503 });

/** GET /api/admin/seed-prices[?region=<id>][&item=<id>][&include=catalog] */
export async function GET(request: Request) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const bank = readSeedBank();
  if (!bank) return noBank();
  const url = new URL(request.url);
  const region = url.searchParams.get("region") ?? undefined;
  const item = url.searchParams.get("item") ?? undefined;
  const prices = await listSeedPrices({ region, item });
  const body: Record<string, unknown> = { prices, regions: Object.fromEntries(Object.entries(bank.regions).map(([id, r]) => [id, { label: r.label, households: r.households }])) };
  if (url.searchParams.get("include") === "catalog") {
    const have = new Set(prices.map((p) => `${p.region}|${p.item_id}`));
    body.catalog = seedCatalogForPrices(bank)
      .filter((c) => !region || c.region === region)
      .map((c) => ({ ...c, has_verified_price: have.has(`${c.region}|${c.item_id}`) }));
  }
  return NextResponse.json(body);
}

/**
 * PUT /api/admin/seed-prices  { prices: [{ item_id, region, vendor, price, unit, url, checked_at, note? }], replace_regions?: [...] }
 * Upserts by (item_id, region, vendor). replace_regions first clears every price in those regions.
 */
export async function PUT(request: Request) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const bank = readSeedBank();
  if (!bank) return noBank();
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  if (!Array.isArray(body.prices)) return NextResponse.json({ error: "prices must be an array." }, { status: 400 });
  if (body.prices.length > 1500) return NextResponse.json({ error: "At most 1500 prices per call." }, { status: 400 });
  const replace = Array.isArray(body.replace_regions) ? body.replace_regions.map(String) : [];
  const badRegion = replace.filter((r) => !bank.regions[r]);
  if (badRegion.length) return NextResponse.json({ error: `Unknown region: ${badRegion.join(", ")}` }, { status: 400 });
  const rows: SeedPriceRow[] = [];
  const errors: string[] = [];
  for (const input of body.prices as Record<string, unknown>[]) {
    const { row, error } = normalizeSeedPrice(input ?? {}, bank);
    if (row) rows.push(row);
    else errors.push(error ?? "bad price");
  }
  // When replacing a region, a bad batch must not wipe the old prices.
  if (replace.length && errors.length) return NextResponse.json({ ok: false, saved: 0, errors, error: "Nothing saved: fix the errors or drop replace_regions." }, { status: 400 });
  await upsertSeedPrices(rows, replace);
  return NextResponse.json({ ok: true, saved: rows.length, errors });
}

/** DELETE /api/admin/seed-prices?region=<id>[&item=<id>][&vendor=<name>]  (region is required; add item and/or vendor to narrow it) */
export async function DELETE(request: Request) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const url = new URL(request.url);
  const region = url.searchParams.get("region");
  if (!region) return NextResponse.json({ error: "region is required." }, { status: 400 });
  await deleteSeedPrices({ region, item: url.searchParams.get("item") ?? undefined, vendor: url.searchParams.get("vendor") ?? undefined });
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { foreignHousehold, ownerOrDeny } from "@/lib/admin";

type Row = { data: string; updated_by: string | null; updated_at: number | null } | null;

/** GET /api/admin/profile?household=<id>  Test support: the raw stored profile row (not merged with seed answers), or null. */
export async function GET(request: Request) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const household = new URL(request.url).searchParams.get("household") ?? "";
  const denied = foreignHousehold(owner, household);
  if (denied) return denied;
  const store = await getStore();
  const row = await store.get("SELECT data, updated_by, updated_at FROM profiles WHERE household_id = ?", [household]);
  const out: Row = row ? { data: String(row.data), updated_by: row.updated_by ? String(row.updated_by) : null, updated_at: row.updated_at ? Number(row.updated_at) : null } : null;
  return NextResponse.json({ row: out });
}

/** PUT /api/admin/profile  { household, row }  Test cleanup: put a snapshot from GET back exactly (row null deletes the row). */
export async function PUT(request: Request) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const body = (await request.json()) as { household?: string; row?: Row };
  if (!body.household || body.row === undefined) return NextResponse.json({ error: "household and row are required." }, { status: 400 });
  const denied = foreignHousehold(owner, body.household);
  if (denied) return denied;
  const store = await getStore();
  if (body.row === null) {
    await store.run("DELETE FROM profiles WHERE household_id = ?", [body.household]);
  } else {
    await store.run(
      `INSERT INTO profiles (household_id, data, updated_by, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(household_id) DO UPDATE SET data = excluded.data, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
      [body.household, body.row.data, body.row.updated_by, body.row.updated_at],
    );
  }
  return NextResponse.json({ ok: true });
}

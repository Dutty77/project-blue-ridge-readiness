import { authorizeHousehold } from "@/lib/tenant";

/** Signed-in members of the household, or anyone reading the demo sample. Read tokens are not accepted. */
export async function canReadSheet(request: Request, id: string): Promise<boolean> {
  const access = await authorizeHousehold(request, id, "read");
  return access.ok;
}

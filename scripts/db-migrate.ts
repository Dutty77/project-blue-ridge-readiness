import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { prepareDatabase } from "../lib/db.ts";

type House = {
  id: string;
  name: string;
  place: string;
  people: string;
  relation?: string;
  planHorizon?: string;
  headline?: string;
  pets: string;
  hasDog: boolean;
  code: string;
  readToken: string;
  storesHeading: string;
  foodBudget: number;
  healthBudget: number;
  gearBudget: number | null;
};

function markdownTopSection(source: string, headingStart: string): string {
  const lines = source.split("\n");
  const start = lines.findIndex((line) => line.startsWith(headingStart));
  if (start < 0) return source;
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    if (lines[index].startsWith("# Section ")) {
      end = index;
      break;
    }
  }
  return lines.slice(start, end).join("\n").trim();
}

async function main() {
  const url = process.env.TURSO_DATABASE_URL;
  const token = process.env.TURSO_AUTH_TOKEN;
  if (!url) {
    console.error("Set TURSO_DATABASE_URL.");
    process.exit(1);
  }
  if (!url.startsWith("file:") && !token) {
    console.error("Set TURSO_AUTH_TOKEN for a remote Turso database.");
    process.exit(1);
  }

  const store = await prepareDatabase(url, token);
  const root = path.join(process.cwd(), "data");
  const access = JSON.parse(readFileSync(path.join(root, "access.json"), "utf8")) as { households: House[] };
  const meals = readFileSync(path.join(root, "meals.md"), "utf8");
  const plan = readFileSync(path.join(root, "plan.md"), "utf8");
  const stores = readFileSync(path.join(root, "stores.md"), "utf8");
  const now = Date.now();

  for (const house of access.households) {
    await store.run(
      `INSERT INTO household_access (
         id, name, place, people, pets, has_dog, code, read_token, stores_heading, food_budget, health_budget, gear_budget
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         place = excluded.place,
         people = excluded.people,
         pets = excluded.pets,
         has_dog = excluded.has_dog,
         code = excluded.code,
         read_token = excluded.read_token,
         stores_heading = excluded.stores_heading,
         food_budget = excluded.food_budget,
         health_budget = excluded.health_budget,
         gear_budget = excluded.gear_budget`,
      [
        house.id,
        house.name,
        house.place,
        house.people,
        house.pets,
        house.hasDog ? 1 : 0,
        house.code,
        house.readToken,
        house.storesHeading,
        house.foodBudget,
        house.healthBudget,
        house.gearBudget,
      ],
    );

    const dir = path.join(root, "households", house.id);
    const slots: Array<[string, string]> = [
      ["food", "food.json"],
      ["health", "health.json"],
      ["weeklyFood", "weekly-food.json"],
      ["weeklyHealth", "weekly-health.json"],
    ];
    if (existsSync(path.join(dir, "gear.json"))) slots.push(["gear", "gear.json"]);
    const bodies: Array<[string, string]> = slots.map(([slot, filename]) => [
      slot,
      readFileSync(path.join(dir, filename), "utf8"),
    ]);
    bodies.push(
      ["stores", markdownTopSection(stores, house.storesHeading)],
      ["meals", meals],
      ["plan", plan],
    );
    for (const [slot, body] of bodies) {
      await store.run(
        `INSERT INTO household_files (household_id, slot, body, note, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(household_id, slot) DO NOTHING`,
        [house.id, slot, body, "Bundled household list", now],
      );
    }
    console.log(`seeded ${house.id} (${house.code})`);
  }

  const users = await store.all("SELECT username FROM users");
  console.log(`schema ready, users in this database: ${users.length}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});

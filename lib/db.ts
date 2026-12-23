import { mkdirSync } from "node:fs";
import path from "node:path";
import type { Client } from "@libsql/client";

type Args = Array<string | number | null>;
type Row = Record<string, unknown>;

export type Store = {
  exec: (sql: string) => Promise<void>;
  get: (sql: string, args?: Args) => Promise<Row | undefined>;
  all: (sql: string, args?: Args) => Promise<Row[]>;
  run: (sql: string, args?: Args) => Promise<void>;
};

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL,
  username_lower TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  household_id TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS marks (
  household_id TEXT NOT NULL,
  key TEXT NOT NULL,
  kind TEXT NOT NULL,
  value TEXT NOT NULL,
  user_id INTEGER,
  username TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (household_id, key)
);
CREATE TABLE IF NOT EXISTS profiles (
  household_id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated_by TEXT,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  item_key TEXT,
  note TEXT,
  quantity TEXT,
  status TEXT NOT NULL,
  review_note TEXT,
  username TEXT,
  created_at INTEGER NOT NULL,
  mime TEXT NOT NULL,
  image_base64 TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS household_files (
  household_id TEXT NOT NULL,
  slot TEXT NOT NULL,
  body TEXT NOT NULL,
  note TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (household_id, slot)
);
CREATE TABLE IF NOT EXISTS household_updates (
  household_id TEXT PRIMARY KEY,
  note TEXT,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS household_access (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  place TEXT NOT NULL,
  people TEXT NOT NULL,
  pets TEXT NOT NULL,
  has_dog INTEGER NOT NULL,
  code TEXT NOT NULL,
  read_token TEXT NOT NULL,
  stores_heading TEXT NOT NULL,
  food_budget INTEGER NOT NULL,
  health_budget INTEGER NOT NULL,
  gear_budget INTEGER
);
CREATE TABLE IF NOT EXISTS help_questions (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  username TEXT,
  question TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  answer TEXT,
  answered_at INTEGER,
  status TEXT NOT NULL DEFAULT 'open',
  seen_at INTEGER
);
CREATE TABLE IF NOT EXISTS additions (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  username TEXT,
  name TEXT,
  qty REAL,
  unit TEXT,
  category TEXT,
  note TEXT,
  status TEXT NOT NULL,
  matched_key TEXT,
  matched_name TEXT,
  matched_list TEXT,
  sort_note TEXT,
  mime TEXT,
  image_base64 TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS deals (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  item_key TEXT,
  item_name TEXT NOT NULL,
  store TEXT NOT NULL,
  channel TEXT NOT NULL,
  location TEXT,
  price REAL,
  regular_price REAL,
  unit TEXT,
  valid_from TEXT,
  valid_to TEXT,
  url TEXT,
  source TEXT,
  fetched_at INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS deals_household ON deals (household_id, active);
CREATE TABLE IF NOT EXISTS item_hidden (
  household_id TEXT NOT NULL,
  item_key TEXT NOT NULL,
  item_name TEXT,
  hidden_by TEXT,
  hidden_at INTEGER NOT NULL,
  PRIMARY KEY (household_id, item_key)
);
CREATE TABLE IF NOT EXISTS purchases (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  username TEXT,
  item_key TEXT,
  item_name TEXT NOT NULL,
  qty REAL,
  unit TEXT,
  price REAL,
  store TEXT,
  channel TEXT,
  location TEXT,
  purchased_at INTEGER NOT NULL,
  deal_id TEXT,
  source TEXT NOT NULL,
  addition_id TEXT,
  mark_key TEXT
);
CREATE INDEX IF NOT EXISTS purchases_household ON purchases (household_id, purchased_at);
CREATE TABLE IF NOT EXISTS receipts (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  username TEXT,
  store TEXT,
  purchased_on TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  note TEXT,
  image_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  processed_at INTEGER,
  processed_by TEXT
);
CREATE INDEX IF NOT EXISTS receipts_household ON receipts (household_id, status);
CREATE TABLE IF NOT EXISTS receipt_images (
  id TEXT PRIMARY KEY,
  receipt_id TEXT NOT NULL,
  household_id TEXT NOT NULL,
  idx INTEGER NOT NULL,
  username TEXT,
  mime TEXT NOT NULL,
  image_base64 TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS seed_prices (
  item_id TEXT NOT NULL,
  region TEXT NOT NULL,
  vendor TEXT NOT NULL,
  price REAL NOT NULL,
  unit TEXT NOT NULL,
  url TEXT NOT NULL,
  checked_at TEXT NOT NULL,
  note TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (item_id, region, vendor)
);
CREATE INDEX IF NOT EXISTS seed_prices_region ON seed_prices (region, item_id);
CREATE INDEX IF NOT EXISTS receipt_images_receipt ON receipt_images (receipt_id, idx);
CREATE TABLE IF NOT EXISTS idempotency_keys (
  key TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  status INTEGER NOT NULL,
  body TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS item_notes (
  household_id TEXT NOT NULL,
  key TEXT NOT NULL,
  note TEXT,
  price REAL,
  username TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (household_id, key)
);
CREATE TABLE IF NOT EXISTS not_for_us (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  item_key TEXT,
  product_name TEXT NOT NULL,
  brand TEXT,
  store TEXT,
  url TEXT,
  reason TEXT,
  added_by TEXT,
  created_at INTEGER NOT NULL,
  source TEXT
);
CREATE INDEX IF NOT EXISTS not_for_us_household ON not_for_us (household_id, created_at);
CREATE TABLE IF NOT EXISTS email_tokens (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  purpose TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE INDEX IF NOT EXISTS email_tokens_lookup ON email_tokens (token_hash, purpose);
CREATE TABLE IF NOT EXISTS subscriptions (
  household_id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  plan TEXT NOT NULL,
  status TEXT NOT NULL,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  current_period_end INTEGER,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS marketing_leads (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  email_lower TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL,
  source TEXT NOT NULL,
  consent_remarketing INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
`;

const EXTRA_TABLES = SCHEMA.slice(SCHEMA.indexOf("CREATE TABLE IF NOT EXISTS help_questions"));

const globalForDb = globalThis as unknown as { store?: Store };

function rowFrom(value: unknown): Row {
  return { ...(value as object) };
}

async function sqliteStore(): Promise<Store> {
  const specifier = "node:sqlite";
  const { DatabaseSync } = (await import(specifier)) as {
    DatabaseSync: new (path: string) => {
      exec: (sql: string) => void;
      prepare: (sql: string) => {
        get: (...args: Args) => unknown;
        all: (...args: Args) => unknown[];
        run: (...args: Args) => void;
      };
    };
  };
  mkdirSync(path.join(process.cwd(), ".data"), { recursive: true });
  const db = new DatabaseSync(path.join(process.cwd(), ".data", "blue-ridge.sqlite"));
  db.exec(SCHEMA);
  return {
    exec: async (sql) => {
      db.exec(sql);
    },
    get: async (sql, args = []) => {
      const row = db.prepare(sql).get(...args);
      return row ? rowFrom(row) : undefined;
    },
    all: async (sql, args = []) => db.prepare(sql).all(...args).map(rowFrom),
    run: async (sql, args = []) => {
      db.prepare(sql).run(...args);
    },
  };
}

function remoteStore(client: Client): Store {
  return {
    exec: async (sql) => {
      const statements = sql
        .split(";")
        .map((part) => part.trim())
        .filter(Boolean);
      for (const statement of statements) await client.execute(statement);
    },
    get: async (sql, args = []) => {
      const result = await client.execute({ sql, args });
      const row = result.rows[0];
      return row ? rowFrom(row) : undefined;
    },
    all: async (sql, args = []) => {
      const result = await client.execute({ sql, args });
      return result.rows.map(rowFrom);
    },
    run: async (sql, args = []) => {
      await client.execute({ sql, args });
    },
  };
}

async function addColumn(store: Store, table: string, name: string, type: string) {
  const cols = await store.all(`PRAGMA table_info(${table})`);
  if (cols.some((column) => String(column.name) === name)) return;
  try {
    await store.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
  } catch {
    /* Another instance may have added it first. */
  }
}

async function migrate(store: Store) {
  const userCols = await store.all("PRAGMA table_info(users)");
  if (!userCols.some((column) => String(column.name) === "household_id")) {
    await store.exec(
      "ALTER TABLE users ADD COLUMN household_id TEXT NOT NULL DEFAULT 'demo'",
    );
  }
  const markCols = await store.all("PRAGMA table_info(marks)");
  if (!markCols.some((column) => String(column.name) === "household_id")) {
    await store.exec(`CREATE TABLE IF NOT EXISTS marks_v2 (
      household_id TEXT NOT NULL,
      key TEXT NOT NULL,
      kind TEXT NOT NULL,
      value TEXT NOT NULL,
      user_id INTEGER,
      username TEXT,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (household_id, key)
    )`);
    try {
      await store.exec(
        `INSERT INTO marks_v2 (household_id, key, kind, value, user_id, username, updated_at)
         SELECT 'demo', key, kind, value, user_id, username, updated_at FROM marks`,
      );
    } catch {
      /* The old table may already be empty. */
    }
    await store.exec("DROP TABLE marks");
    await store.exec("ALTER TABLE marks_v2 RENAME TO marks");
  }
  await store.exec(`CREATE TABLE IF NOT EXISTS profiles (
    household_id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    updated_by TEXT,
    updated_at INTEGER NOT NULL
  )`);
  await store.exec(`CREATE TABLE IF NOT EXISTS photos (
    id TEXT PRIMARY KEY,
    household_id TEXT NOT NULL,
    item_key TEXT,
    note TEXT,
    quantity TEXT,
    status TEXT NOT NULL,
    review_note TEXT,
    username TEXT,
    created_at INTEGER NOT NULL,
    mime TEXT NOT NULL,
    image_base64 TEXT NOT NULL
  )`);
  await store.exec(`CREATE TABLE IF NOT EXISTS household_files (
    household_id TEXT NOT NULL,
    slot TEXT NOT NULL,
    body TEXT NOT NULL,
    note TEXT,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (household_id, slot)
  )`);
  await store.exec(`CREATE TABLE IF NOT EXISTS household_updates (
    household_id TEXT PRIMARY KEY,
    note TEXT,
    updated_at INTEGER NOT NULL
  )`);
  await store.exec(EXTRA_TABLES);
  await store.exec(`CREATE TABLE IF NOT EXISTS location_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    household_id TEXT NOT NULL,
    city TEXT,
    state TEXT,
    zip TEXT,
    place TEXT,
    requested_by TEXT,
    requested_at INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending'
  )`);
  await store.exec(`CREATE INDEX IF NOT EXISTS location_requests_hh ON location_requests (household_id, status)`);
  await store.exec(`CREATE TABLE IF NOT EXISTS pantry_items (
    id TEXT PRIMARY KEY,
    household_id TEXT NOT NULL,
    name TEXT NOT NULL,
    brand TEXT,
    size TEXT,
    qty REAL NOT NULL DEFAULT 0,
    kcal_each REAL NOT NULL DEFAULT 0,
    carbs_each REAL NOT NULL DEFAULT 0,
    protein_each REAL NOT NULL DEFAULT 0,
    fat_each REAL NOT NULL DEFAULT 0,
    servings_each REAL,
    sub TEXT NOT NULL,
    upc TEXT,
    photo TEXT,
    photo_source TEXT,
    nutrition TEXT NOT NULL DEFAULT 'est',
    source TEXT NOT NULL,
    receipt_id TEXT,
    addition_id TEXT,
    list_key TEXT,
    added_by TEXT,
    updated_by TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`);
  await store.exec(`CREATE INDEX IF NOT EXISTS pantry_items_hh ON pantry_items (household_id)`);
  await store.exec(`CREATE TABLE IF NOT EXISTS pantry_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    household_id TEXT NOT NULL,
    item_id TEXT NOT NULL,
    delta REAL NOT NULL,
    how TEXT NOT NULL,
    username TEXT,
    at INTEGER NOT NULL
  )`);
  await store.exec(`CREATE INDEX IF NOT EXISTS pantry_log_item ON pantry_log (household_id, item_id)`);
  await store.exec(`CREATE TABLE IF NOT EXISTS household_invites (
    id TEXT PRIMARY KEY,
    household_id TEXT NOT NULL,
    email TEXT NOT NULL,
    email_lower TEXT NOT NULL,
    token_hash TEXT NOT NULL,
    invited_by INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    accepted_at INTEGER,
    accepted_user_id INTEGER
  )`);
  await store.exec(`CREATE INDEX IF NOT EXISTS household_invites_hh ON household_invites (household_id, email_lower)`);
  await store.exec(`CREATE TABLE IF NOT EXISTS leaderboard_groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_by_household TEXT NOT NULL,
    invite_code TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL
  )`);
  await store.exec(`CREATE TABLE IF NOT EXISTS leaderboard_group_members (
    group_id TEXT NOT NULL,
    household_id TEXT NOT NULL,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL,
    joined_at INTEGER NOT NULL,
    PRIMARY KEY (group_id, household_id)
  )`);
  await store.exec(`CREATE TABLE IF NOT EXISTS leaderboard_group_invites (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    email TEXT NOT NULL,
    email_lower TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    invited_by_household TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    accepted_household_id TEXT
  )`);
  await store.exec(`CREATE TABLE IF NOT EXISTS marketing_leads (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    email_lower TEXT NOT NULL UNIQUE,
    code TEXT NOT NULL,
    source TEXT NOT NULL,
    consent_remarketing INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  )`);
  await store.exec(`CREATE TABLE IF NOT EXISTS pantry_receipt_lines (
    addition_id TEXT PRIMARY KEY,
    household_id TEXT NOT NULL,
    receipt_id TEXT,
    decision TEXT NOT NULL,
    pantry_item_id TEXT,
    username TEXT,
    at INTEGER NOT NULL
  )`);
  await addColumn(store, "users", "email", "TEXT");
  await addColumn(store, "users", "email_lower", "TEXT");
  await addColumn(store, "users", "email_verified_at", "INTEGER");
  await addColumn(store, "users", "role", "TEXT NOT NULL DEFAULT 'member'");
  await addColumn(store, "users", "google_sub", "TEXT");
  await addColumn(store, "users", "onboarding_done", "INTEGER NOT NULL DEFAULT 0");
  await addColumn(store, "household_access", "zip", "TEXT");
  await store.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower ON users(email_lower) WHERE email_lower IS NOT NULL",
  );
  await store.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL",
  );
  const addCols = new Set((await store.all("PRAGMA table_info(additions)")).map((c) => String(c.name)));
  const wanted: Array<[string, string]> = [
    ["receipt_id", "TEXT"],
    ["price", "REAL"],
    ["store", "TEXT"],
    ["flagged", "INTEGER NOT NULL DEFAULT 0"],
    ["source", "TEXT"],
    ["jar_json", "TEXT"],
    ["meat_json", "TEXT"],
  ];
  for (const [col, type] of wanted) {
    if (!addCols.has(col)) {
      try {
        await store.exec(`ALTER TABLE additions ADD COLUMN ${col} ${type}`);
      } catch {
        /* Another instance may have added it first. */
      }
    }
  }
}

const globalMigrate = globalThis as unknown as { migrated?: boolean };

export async function getStore(): Promise<Store> {
  if (!globalForDb.store) {
    const url = process.env.TURSO_DATABASE_URL;
    if (url) {
      globalForDb.store = await openLibsql(url, process.env.TURSO_AUTH_TOKEN);
    } else {
      globalForDb.store = await sqliteStore();
    }
  }
  if (!globalMigrate.migrated) {
    await migrate(globalForDb.store);
    globalMigrate.migrated = true;
  }
  return globalForDb.store;
}

async function openLibsql(url: string, authToken?: string): Promise<Store> {
  const { createClient } = await import("@libsql/client");
  const client = createClient(authToken ? { url, authToken } : { url });
  const store = remoteStore(client);
  await store.exec(SCHEMA);
  return store;
}

export async function prepareDatabase(url: string, authToken?: string): Promise<Store> {
  const store = await openLibsql(url, authToken);
  await migrate(store);
  return store;
}

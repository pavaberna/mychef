import fs from "node:fs";
import path from "node:path";
import { Client } from "pg";
import { adminConfig, appRole } from "./db";

const migrationsDir = path.resolve(__dirname, "../migrations");
const LOCK_ID = 727274;

export async function migrate() {
  const client = new Client(adminConfig);
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [LOCK_ID]);
    await runMigrations(client);
    await setUpAppRole(client);
    await client.query("COMMIT");
  } finally {
    await client.end();
  }
}

async function runMigrations(client: Client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
  const done = await client.query("SELECT name FROM schema_migrations");
  const doneNames = new Set(done.rows.map((row) => row.name));
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  for (const file of files) {
    if (doneNames.has(file)) continue;
    await client.query(fs.readFileSync(path.join(migrationsDir, file), "utf8"));
    await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [
      file,
    ]);
    console.log(`Adatbázis frissítve: ${file}`);
  }
}

async function setUpAppRole(client: Client) {
  const role = client.escapeIdentifier(appRole.user);
  const existing = await client.query(
    "SELECT 1 FROM pg_roles WHERE rolname = $1",
    [appRole.user],
  );
  if (existing.rows.length === 0) await client.query(`CREATE ROLE ${role}`);
  await client.query(
    `ALTER ROLE ${role} WITH LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE
     PASSWORD ${client.escapeLiteral(appRole.password)}`,
  );

  const tables = await client.query(
    `SELECT oid::regclass::text AS name FROM pg_class
     WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND relrowsecurity`,
  );
  const names = tables.rows.map((row) => row.name).join(", ");
  await client.query(`
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${role};
    GRANT USAGE ON SCHEMA public TO ${role};
    GRANT SELECT, INSERT, UPDATE, DELETE ON ${names} TO ${role};
    GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO ${role}`);
}

import fs from "node:fs";
import path from "node:path";
import { withTransaction } from "./db";

const migrationsDir = path.resolve(__dirname, "../migrations");
const LOCK_ID = 727274;

// Induláskor lefuttatja azokat a migrations/*.sql fájlokat, amelyek ezen az
// adatbázison még nem futottak le. Egy tranzakció az egész: ha bármelyik
// hibás, az adatbázis úgy marad, ahogy volt.
export async function migrate() {
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  await withTransaction(async (client) => {
    // Ha egyszerre két példány indul, a második megvárja az elsőt.
    await client.query("SELECT pg_advisory_xact_lock($1)", [LOCK_ID]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name       TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
    const done = await client.query("SELECT name FROM schema_migrations");
    const doneNames = new Set(done.rows.map((row) => row.name));

    for (const file of files) {
      if (doneNames.has(file)) continue;
      await client.query(
        fs.readFileSync(path.join(migrationsDir, file), "utf8"),
      );
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [
        file,
      ]);
      console.log(`Adatbázis frissítve: ${file}`);
    }
  });
}

import { createHmac } from "node:crypto";
import {
  Pool,
  types,
  type ClientConfig,
  type PoolClient,
  type QueryResult,
} from "pg";

export const port = Number(process.env.PORT ?? 3000);

types.setTypeParser(1700, (value) => parseFloat(value));
types.setTypeParser(1082, (value) => value);

// Az adatbázis tulajdonosa. Rá nem vonatkozik a háztartások szétválasztása,
// ezért csak induláskor, a migrációkhoz használjuk (migrate.ts).
export const adminConfig = {
  host: process.env.DB_HOST ?? "localhost",
  port: Number(process.env.DB_PORT ?? 5433),
  user: process.env.DB_USER ?? "mychef",
  password: process.env.DB_PASSWORD ?? "mychef",
  database: process.env.DB_NAME ?? "mychef",
} satisfies ClientConfig;

// A kéréseket ez a korlátozott jogú felhasználó szolgálja ki. A migrate.ts hozza
// létre. A jelszava a tulajdonoséból számolódik, így nem kell külön megadni.
export const appRole = {
  user: process.env.DB_APP_USER ?? "mychef_app",
  password: createHmac("sha256", adminConfig.password)
    .update("mychef_app")
    .digest("hex"),
};

// Szándékosan nincs exportálva: adatot csak a householdDb-n keresztül lehet
// lekérdezni, így nem maradhat ki a háztartás beállítása.
const pool = new Pool({ ...adminConfig, ...appRole });

// Ha az adatbázis újraindul, az üresjárati kapcsolat hibája ne állítsa le a szervert.
pool.on("error", (error) => {
  console.error("Adatbázis-kapcsolat megszakadt:", error.message);
});

export async function getDatabaseTime() {
  const result = await pool.query("SELECT now() AS time");
  return result.rows[0].time as Date;
}

export function closePool() {
  return pool.end();
}

export type Db = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  query(sql: string, params?: unknown[]): Promise<QueryResult<any>>;
  // Minden vagy semmi: hiba esetén visszavonja az összes módosítást.
  transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T>;
};

// A kapcsolatok közösek, ezért minden használat előtt beállítjuk, minek a
// nevében dolgozik. A beállítás csak az adott tranzakcióra érvényes.
function scopedDb(setting: string, value: string): Db {
  async function transaction<T>(work: (client: PoolClient) => Promise<T>) {
    const client = await pool.connect();
    let broken: Error | undefined;
    try {
      await client.query("BEGIN");
      await client.query("SELECT set_config($1, $2, true)", [setting, value]);
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch((rollbackError: Error) => {
        broken = rollbackError;
      });
      throw error;
    } finally {
      // Ha a visszavonás sem sikerült, a kapcsolatot eldobjuk.
      client.release(broken);
    }
  }

  return {
    transaction,
    query: (sql, params) => transaction((client) => client.query(sql, params)),
  };
}

// Egy háztartás adatai: receptek, listák, menü, napló.
export function householdDb(householdId: number): Db {
  if (!Number.isInteger(householdId) || householdId <= 0) {
    throw new Error("Hibás háztartás-azonosító");
  }
  return scopedDb("app.household_id", String(householdId));
}

// Felhasználók és belépések. A háztartások adatait ez nem látja.
export const authDb = scopedDb("app.scope", "auth");

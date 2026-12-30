import { Pool, types, type PoolClient } from "pg";

export const port = Number(process.env.PORT ?? 3000);

export const pool = new Pool({
  host: process.env.DB_HOST ?? "localhost",
  port: Number(process.env.DB_PORT ?? 5433),
  user: process.env.DB_USER ?? "mychef",
  password: process.env.DB_PASSWORD ?? "mychef",
  database: process.env.DB_NAME ?? "mychef",
});

// Ha az adatbázis újraindul, az üresjárati kapcsolat hibája ne állítsa le a szervert.
pool.on("error", (error) => {
  console.error("Adatbázis-kapcsolat megszakadt:", error.message);
});

types.setTypeParser(1700, (value) => parseFloat(value));
types.setTypeParser(1082, (value) => value);

// Minden vagy semmi: hiba esetén visszavonja az összes módosítást.
export async function withTransaction<T>(
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

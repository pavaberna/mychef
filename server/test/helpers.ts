import { randomUUID } from "node:crypto";
import fs from "node:fs";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { Pool } from "pg";

const TEST_DB = {
  host: "127.0.0.1",
  port: 5434,
  user: "mychef_test",
  password: "mychef_test",
};

// Minden tesztfájl saját adatbázist és feltöltési mappát kap, így párhuzamosan futhatnak.
export async function startTestApp() {
  const database = `test_${randomUUID().replaceAll("-", "")}`;
  const uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), "mychef-test-"));

  const server = new Pool({ ...TEST_DB, database: "postgres", max: 1 });
  await server.query(`CREATE DATABASE ${database}`);
  // Tulajdonosként kapcsolódik, ezért minden háztartás adatát látja.
  const pool = new Pool({ ...TEST_DB, database, max: 2 });

  process.env.DB_HOST = TEST_DB.host;
  process.env.DB_PORT = String(TEST_DB.port);
  process.env.DB_USER = TEST_DB.user;
  process.env.DB_PASSWORD = TEST_DB.password;
  process.env.DB_NAME = database;
  process.env.DB_APP_USER = `${database}_app`;
  process.env.UPLOADS_DIR = uploadsDir;

  // Csak a beállítások után töltjük be, mert a db.ts betöltéskor olvassa őket.
  const { createApp } = require("../src/app") as typeof import("../src/app");
  const db = require("../src/db") as typeof import("../src/db");
  const { migrate } =
    require("../src/migrate") as typeof import("../src/migrate");
  await migrate();
  // Élesben a belépésből derül ki a háztartás, a tesztekben fejlécből.
  const app = createApp((req) => Number(req.get("x-test-household") ?? 1));
  const listener = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => listener.once("listening", resolve));
  const url = `http://127.0.0.1:${(listener.address() as AddressInfo).port}`;

  async function requestAs(
    household: number,
    method: string,
    route: string,
    body?: unknown,
  ) {
    const headers: Record<string, string> = {
      "x-test-household": String(household),
    };
    const isForm = body instanceof FormData;
    if (body !== undefined && !isForm) {
      headers["Content-Type"] = "application/json";
    }
    const response = await fetch(url + route, {
      method,
      headers,
      body: isForm || body === undefined ? body : JSON.stringify(body),
    });
    const text = await response.text();
    const isJson = response.headers.get("content-type")?.includes("json");
    return {
      status: response.status,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      body: (isJson ? JSON.parse(text) : text) as any,
    };
  }

  return {
    url,
    pool,
    db,
    migrate,
    requestAs,
    request: (method: string, route: string, body?: unknown) =>
      requestAs(1, method, route, body),
    uploadedFiles: () => fs.readdirSync(uploadsDir),
    async stop() {
      listener.closeAllConnections();
      await new Promise((resolve) => listener.close(resolve));
      await db.closePool();
      await pool.end();
      // A pool.end() nem várja meg, amíg az adatbázis is lezárja a kapcsolatokat.
      for (let i = 0; i < 100; i++) {
        const open = await server.query(
          "SELECT 1 FROM pg_stat_activity WHERE datname = $1",
          [database],
        );
        if (open.rows.length === 0) break;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      await server.query(`DROP DATABASE ${database}`);
      await server.query(`DROP ROLE ${database}_app`);
      await server.end();
      fs.rmSync(uploadsDir, { recursive: true, force: true });
    },
  };
}

export type TestApp = Awaited<ReturnType<typeof startTestApp>>;

type FormIngredient = {
  name: string;
  quantity?: number | null;
  unit?: string | null;
};

export function recipeForm(
  fields: {
    name?: string;
    description?: string;
    sourceUrl?: string;
    ingredients?: FormIngredient[] | string;
    removeImage?: boolean;
  },
  image?: { type: string; bytes: number },
) {
  const form = new FormData();
  if (fields.name !== undefined) form.append("name", fields.name);
  if (fields.description) form.append("description", fields.description);
  if (fields.sourceUrl) form.append("sourceUrl", fields.sourceUrl);
  if (fields.removeImage) form.append("removeImage", "true");
  form.append(
    "ingredients",
    typeof fields.ingredients === "string"
      ? fields.ingredients
      : JSON.stringify(fields.ingredients ?? []),
  );
  if (image) {
    form.append(
      "image",
      new Blob([new Uint8Array(image.bytes)], { type: image.type }),
      "kep",
    );
  }
  return form;
}

export const PNG = { type: "image/png", bytes: 100 };

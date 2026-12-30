import { randomUUID } from "node:crypto";
import fs from "node:fs";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { Client } from "pg";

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

  const admin = new Client({ ...TEST_DB, database: "postgres" });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${database}`);

  const setup = new Client({ ...TEST_DB, database });
  await setup.connect();
  await setup.query(
    fs.readFileSync(path.resolve(__dirname, "../../db/init.sql"), "utf8"),
  );
  await setup.end();

  process.env.DB_HOST = TEST_DB.host;
  process.env.DB_PORT = String(TEST_DB.port);
  process.env.DB_USER = TEST_DB.user;
  process.env.DB_PASSWORD = TEST_DB.password;
  process.env.DB_NAME = database;
  process.env.UPLOADS_DIR = uploadsDir;

  // Csak a beállítások után töltjük be, mert a db.ts betöltéskor olvassa őket.
  const { app } = require("../src/app") as typeof import("../src/app");
  const { pool } = require("../src/db") as typeof import("../src/db");
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  async function request(method: string, route: string, body?: unknown) {
    const isForm = body instanceof FormData;
    const response = await fetch(url + route, {
      method,
      headers:
        body === undefined || isForm
          ? undefined
          : { "Content-Type": "application/json" },
      body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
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
    request,
    uploadedFiles: () => fs.readdirSync(uploadsDir),
    async stop() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await pool.end();
      await admin.query(`DROP DATABASE ${database} WITH (FORCE)`);
      await admin.end();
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

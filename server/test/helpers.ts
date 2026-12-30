import { randomUUID } from "node:crypto";
import fs from "node:fs";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { Pool } from "pg";
import type { GoogleProfile } from "../src/google";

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
  const { emailKey } = require("../src/email") as typeof import("../src/email");
  const users = require("../src/users") as typeof import("../src/users");
  const app = createApp({
    googleClientId: "teszt.apps.googleusercontent.com",
    // A Google helyett: a "credential" maga a profil JSON-ben.
    verifyCredential: async (credential) =>
      JSON.parse(credential) as GoogleProfile,
  });
  const listener = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => listener.once("listening", resolve));
  const url = `http://127.0.0.1:${(listener.address() as AddressInfo).port}`;

  async function send(
    method: string,
    route: string,
    options: {
      body?: unknown;
      cookie?: string;
      headers?: Record<string, string>;
    } = {},
  ) {
    const { body, cookie } = options;
    const headers: Record<string, string> = { ...options.headers };
    if (cookie) headers.cookie = cookie;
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
      headers: response.headers,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      body: (isJson ? JSON.parse(text) : text) as any,
    };
  }

  async function addUser(household: number, email: string, active = true) {
    const { rows } = await pool.query(
      `INSERT INTO users (household_id, email, email_key, active, is_owner)
       VALUES ($1, $2, $3, $4, NOT EXISTS (
         SELECT 1 FROM users WHERE household_id = $1 AND is_owner
       )) RETURNING id`,
      [household, email, emailKey(email), active],
    );
    return rows[0].id as number;
  }

  // Belépés a megadott Google-fiókkal. A süti úgy jön vissza, ahogy a böngésző küldené.
  async function login(profile: Partial<GoogleProfile>, cookie?: string) {
    const response = await send("POST", "/api/auth/google", {
      cookie,
      body: {
        credential: JSON.stringify({
          subject: `google-${profile.email}`,
          emailTrusted: true,
          name: null,
          picture: null,
          ...profile,
        }),
      },
    });
    const setCookie = response.headers.get("set-cookie") ?? "";
    return { ...response, setCookie, cookie: setCookie.split(";")[0] };
  }

  // Háztartásonként egy tesztfelhasználó, aki az első kérésnél lép be.
  const cookies = new Map<number, Promise<string>>();
  async function requestAs(
    household: number,
    method: string,
    route: string,
    body?: unknown,
  ) {
    let cookie = cookies.get(household);
    if (!cookie) {
      cookie = (async () => {
        const email = `teszt${household}@gmail.com`;
        await addUser(household, email);
        return (await login({ email })).cookie;
      })();
      cookies.set(household, cookie);
    }
    return send(method, route, { body, cookie: await cookie });
  }

  // Két üres háztartás, felhasználók nélkül.
  async function resetHouseholds() {
    cookies.clear();
    await pool.query("DELETE FROM users");
    await pool.query("DELETE FROM access_requests");
    await pool.query("UPDATE app_settings SET registration_open = false");
    await pool.query("DELETE FROM households");
    await pool.query(
      "INSERT INTO households (id, name) VALUES (1, 'Anna'), (2, 'Béla')",
    );
    await pool.query("SELECT setval('households_id_seq', 2)");
  }

  return {
    url,
    send,
    addUser,
    login,
    users,
    resetHouseholds,
    pool,
    db,
    migrate,
    requestAs,
    request: (method: string, route: string, body?: unknown) =>
      requestAs(1, method, route, body),
    uploadsDir,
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
  image?: { type: string; data: Uint8Array<ArrayBuffer> },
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
    form.append("image", new Blob([image.data], { type: image.type }), "kep");
  }
  return form;
}

// Egy valódi, 1x1 képpontos kép.
export const PNG = {
  type: "image/png",
  data: Uint8Array.from(
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    ),
  ),
};

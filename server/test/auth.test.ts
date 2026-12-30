import assert from "node:assert/strict";
import { createSign, generateKeyPairSync } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import { OAuth2Client } from "google-auth-library";
import { readConfig } from "../src/config";
import { emailKey } from "../src/email";
import { createGoogleVerifier } from "../src/google";
import { PNG, recipeForm, startTestApp, type TestApp } from "./helpers";

let app: TestApp;

before(async () => {
  app = await startTestApp();
});
after(() => app.stop());
beforeEach(() => app.resetHouseholds());

const count = async (table: string) =>
  (await app.pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;

test("belépés nélkül semmi nem érhető el", async () => {
  const { body: recipe } = await app.request(
    "POST",
    "/api/recipes",
    recipeForm({ name: "Titkos" }, PNG),
  );
  const routes: [string, string][] = [
    ["GET", "/api/recipes"],
    ["POST", "/api/recipes"],
    ["PUT", `/api/recipes/${recipe.id}`],
    ["DELETE", `/api/recipes/${recipe.id}`],
    ["PUT", `/api/recipes/${recipe.id}/cooked/2026-12-01`],
    ["DELETE", `/api/recipes/${recipe.id}/cooked/2026-12-01`],
    ["GET", "/api/ingredients"],
    ["GET", "/api/meal-plan"],
    ["POST", `/api/meal-plan/${recipe.id}`],
    ["PUT", `/api/meal-plan/${recipe.id}`],
    ["DELETE", `/api/meal-plan/${recipe.id}`],
    ["GET", "/api/shopping-list"],
    ["POST", "/api/shopping-list/custom"],
    ["PUT", "/api/shopping-list/order"],
    ["DELETE", "/api/shopping-list/removed"],
    ["GET", "/api/units"],
    ["POST", "/api/units"],
    ["GET", "/api/nincs-ilyen"],
    ["GET", recipe.image_path],
    ["GET", "/uploads/nincs-ilyen.png"],
  ];
  for (const [method, route] of routes) {
    for (const cookie of [undefined, "mychef-session=kitalalt", "masik=1"]) {
      const response = await app.send(method, route, { cookie });
      assert.equal(response.status, 401, `${method} ${route} (${cookie})`);
    }
  }
  assert.equal(await count("recipes"), 1);
  assert.equal((await app.send("GET", "/api/health")).status, 200);
});

test("csak a felvett cím léphet be", async () => {
  await app.addUser(1, "anna@gmail.com");
  await app.addUser(1, "ceges@freemail.hu");

  const stranger = await app.login({ email: "idegen@gmail.com" });
  assert.equal(stranger.status, 403);
  assert.match(stranger.body.error, /idegen@gmail\.com/);
  assert.equal(stranger.setCookie, "");

  // Más levelezőnél a Google nem kezeskedik azért, hogy a cím még az övé.
  const untrusted = await app.login({
    email: "ceges@freemail.hu",
    emailTrusted: false,
  });
  assert.equal(untrusted.status, 403);
  assert.equal(await count("sessions"), 0);
  assert.equal(await count("user_identities"), 0);

  const anna = await app.login({ email: "An.na+recept@gmail.com" });
  assert.equal(anna.status, 200);
  assert.deepEqual(Object.keys(anna.body.user).sort(), [
    "email",
    "householdId",
    "id",
    "isAdmin",
    "name",
    "needsSetup",
  ]);
  assert.equal(anna.body.user.isAdmin, false);
  const session = await app.send("GET", "/api/auth/session", {
    cookie: anna.cookie,
  });
  assert.equal(session.body.user.email, "anna@gmail.com");
  assert.equal(session.headers.get("cache-control"), "no-store");
});

test("belépés után a Google-fiók számít, nem az e-mail-cím", async () => {
  await app.addUser(1, "anna@gmail.com");
  await app.login({ email: "anna@gmail.com", subject: "111" });

  const other = await app.login({ email: "anna@gmail.com", subject: "222" });
  assert.equal(other.status, 403);
  const renamed = await app.login({
    email: "uj.anna@gmail.com",
    subject: "111",
  });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.user.email, "anna@gmail.com");
});

test("két egyszerre érkező első belépés sem ütközik", async () => {
  await app.addUser(1, "anna@gmail.com");
  const results = await Promise.all(
    Array.from({ length: 6 }, () => app.login({ email: "anna@gmail.com" })),
  );
  assert.deepEqual(
    results.map((result) => result.status),
    [200, 200, 200, 200, 200, 200],
  );
  assert.equal(await count("user_identities"), 1);
});

test("egy háztartás tagjai ugyanazt látják", async () => {
  await app.addUser(1, "anna@gmail.com");
  await app.addUser(1, "peti@gmail.com");
  const anna = await app.login({ email: "anna@gmail.com" });
  const peti = await app.login({ email: "peti@gmail.com" });
  await app.send("POST", "/api/recipes", {
    cookie: anna.cookie,
    body: recipeForm({ name: "Közös leves" }),
  });
  const { body } = await app.send("GET", "/api/recipes", {
    cookie: peti.cookie,
  });
  assert.equal(body[0].name, "Közös leves");
});

test("a letiltás azonnal kiléptet", async () => {
  const id = await app.addUser(1, "anna@gmail.com");
  const { cookie } = await app.login({ email: "anna@gmail.com" });
  assert.equal((await app.send("GET", "/api/recipes", { cookie })).status, 200);
  await app.pool.query("UPDATE users SET active = false WHERE id = $1", [id]);
  assert.equal((await app.send("GET", "/api/recipes", { cookie })).status, 401);
  assert.equal((await app.login({ email: "anna@gmail.com" })).status, 403);
});

test("kijelentkezés után az ellopott süti sem használható", async () => {
  await app.addUser(1, "anna@gmail.com");
  const phone = await app.login({ email: "anna@gmail.com" });
  const laptop = await app.login({ email: "anna@gmail.com" });
  const logout = await app.send("POST", "/api/auth/logout", {
    cookie: phone.cookie,
  });
  assert.equal(logout.status, 204);
  assert.match(logout.headers.get("set-cookie") ?? "", /mychef-session=;/);
  const statuses = await Promise.all(
    [phone, laptop].map(
      async ({ cookie }) =>
        (await app.send("GET", "/api/recipes", { cookie })).status,
    ),
  );
  assert.deepEqual(statuses, [401, 200]);
  assert.equal((await app.send("POST", "/api/auth/logout")).status, 204);

  // Újbóli belépéskor a böngésző régi belépése megszűnik.
  const again = await app.login({ email: "anna@gmail.com" }, laptop.cookie);
  assert.notEqual(again.cookie, laptop.cookie);
  assert.equal(await count("sessions"), 1);
});

test("a belépés lejár, de használat közben meghosszabbodik", async () => {
  await app.addUser(1, "anna@gmail.com");
  const { cookie, setCookie } = await app.login({ email: "anna@gmail.com" });
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Lax/);
  assert.match(setCookie, /Max-Age=2592000/);

  // Az adatbázisban csak a lenyomat van, a süti értéke nincs.
  const { rows } = await app.pool.query("SELECT token_hash FROM sessions");
  assert.ok(!cookie.includes(rows[0].token_hash));

  const get = () => app.send("GET", "/api/recipes", { cookie });
  assert.equal((await get()).headers.get("set-cookie"), null);
  await app.pool.query(
    "UPDATE sessions SET expires_at = now() + interval '5 days'",
  );
  assert.match(
    (await get()).headers.get("set-cookie") ?? "",
    /Max-Age=2592000/,
  );
  const extended = await app.pool.query(
    "SELECT expires_at > now() + interval '29 days' AS ok FROM sessions",
  );
  assert.ok(extended.rows[0].ok);

  await app.pool.query("UPDATE sessions SET expires_at = now()");
  assert.equal((await get()).status, 401);
});

test("más oldalról nem indítható módosítás", async () => {
  await app.addUser(1, "anna@gmail.com");
  const { cookie } = await app.login({ email: "anna@gmail.com" });
  const host = new URL(app.url).host;
  const attempts: [Record<string, string>, number][] = [
    [{ "sec-fetch-site": "cross-site" }, 403],
    [{ "sec-fetch-site": "same-site" }, 403],
    [{ origin: "https://gonosz.hu" }, 403],
    [{ origin: "null" }, 403],
    [{ origin: `http://${host}` }, 201],
    [{ "sec-fetch-site": "same-origin" }, 201],
  ];
  for (const [index, [headers, status]] of attempts.entries()) {
    const response = await app.send("POST", "/api/units", {
      cookie,
      headers,
      body: { name: `egység${index}` },
    });
    assert.equal(response.status, status, JSON.stringify(headers));
  }
  assert.equal(await count("custom_units"), 2);
});

test("hibás belépési kérés és túl sok próbálkozás", async () => {
  for (const body of [undefined, {}, { credential: 5 }, { credential: "" }]) {
    const response = await app.send("POST", "/api/auth/google", { body });
    assert.equal(response.status, 400, JSON.stringify(body));
  }
  const bad = await app.send("POST", "/api/auth/google", {
    body: { credential: "nem google" },
  });
  assert.equal(bad.status, 401);

  // Külön látogatónként számol, a proxytól kapott cím alapján.
  const attempt = (ip: string) =>
    app.send("POST", "/api/auth/google", {
      headers: { "x-forwarded-for": ip },
      body: { credential: "nem google" },
    });
  for (let i = 0; i < 30; i++) {
    assert.equal((await attempt("203.0.113.5")).status, 401);
  }
  const blocked = await attempt("203.0.113.5");
  assert.equal(blocked.status, 429);
  assert.match(blocked.body.error, /Túl sok/);
  assert.equal((await attempt("203.0.113.6")).status, 401);
});

test("az admin mindig be tud lépni", async () => {
  await app.users.ensureAdmin("Anna@Gmail.com");
  await app.users.ensureAdmin("anna@gmail.com");
  await app.pool.query("UPDATE users SET active = false, is_admin = false");
  await app.users.ensureAdmin("anna@gmail.com");
  assert.equal(await count("users"), 1);
  const { body } = await app.login({ email: "anna@gmail.com" });
  assert.equal(body.user.isAdmin, true);

  // Ha az .env-be másik cím kerül, a régi admin sima felhasználó lesz.
  await app.pool.query("UPDATE users SET household_id = 2");
  await app.pool.query("DELETE FROM households WHERE id = 1");
  await app.users.ensureAdmin("peti@gmail.com");
  const { rows } = await app.pool.query(
    "SELECT email, is_admin, household_id FROM users ORDER BY id",
  );
  assert.deepEqual(rows, [
    { email: "anna@gmail.com", is_admin: false, household_id: 2 },
    { email: "peti@gmail.com", is_admin: true, household_id: 2 },
  ]);
});

test("biztonsági fejlécek", async () => {
  const { headers } = await app.send("GET", "/api/health");
  const csp = headers.get("content-security-policy") ?? "";
  assert.match(csp, /frame-ancestors 'none'/);
  assert.ok(!/script-src[^;]*unsafe/.test(csp));
  assert.equal(headers.get("x-content-type-options"), "nosniff");
  assert.equal(
    headers.get("cross-origin-opener-policy"),
    "same-origin-allow-popups",
  );
  assert.equal(headers.get("x-powered-by"), null);
});

test("csak a Google által nekünk aláírt belépést fogadja el", async (t) => {
  const google = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const attacker = generateKeyPairSync("rsa", { modulusLength: 2048 });
  t.mock.method(
    OAuth2Client.prototype,
    "getFederatedSignonCertsAsync",
    async () => ({
      certs: { k1: google.publicKey.export({ type: "spki", format: "pem" }) },
      format: "PEM",
    }),
  );
  const verify = createGoogleVerifier("mychef.apps.googleusercontent.com");
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: "https://accounts.google.com",
    aud: "mychef.apps.googleusercontent.com",
    sub: "111",
    email: "Anna@gmail.com",
    email_verified: true,
    iat: now,
    exp: now + 3600,
  };
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const sign = (change: object, key = google.privateKey, alg = "RS256") => {
    const text = `${encode({ alg, kid: "k1" })}.${encode({ ...claims, ...change })}`;
    if (alg === "none") return `${text}.`;
    return `${text}.${createSign("RSA-SHA256").update(text).sign(key, "base64url")}`;
  };

  assert.deepEqual(await verify(sign({})), {
    subject: "111",
    email: "anna@gmail.com",
    emailTrusted: true,
    name: null,
    picture: null,
  });
  for (const [change, trusted] of [
    [{ email_verified: false }, false],
    [{ email: "a@freemail.hu" }, false],
    [{ email: "a@ceg.hu", hd: "ceg.hu" }, true],
    [{ email: "a@gmail.com.gonosz.hu" }, false],
  ] as const) {
    assert.equal((await verify(sign(change))).emailTrusted, trusted);
  }

  await assert.rejects(verify(sign({}, attacker.privateKey)));
  await assert.rejects(verify(sign({}, google.privateKey, "none")));
  await assert.rejects(
    verify(sign({ aud: "masik.apps.googleusercontent.com" })),
  );
  await assert.rejects(verify(sign({ iss: "https://gonosz.hu" })));
  await assert.rejects(verify(sign({ iat: now - 90000, exp: now - 86400 })));
  await assert.rejects(verify(sign({ email: undefined })));
  await assert.rejects(verify("nem token"));
});

test("e-mail egységesítés és kötelező beállítások", () => {
  assert.equal(emailKey(" Kis.Peti+x@GoogleMail.com "), "kispeti@gmail.com");
  assert.equal(emailKey("Kis.Peti+x@ceg.hu"), "kis.peti+x@ceg.hu");

  const { GOOGLE_CLIENT_ID, ADMIN_EMAIL } = process.env;
  try {
    process.env.GOOGLE_CLIENT_ID = "";
    process.env.ADMIN_EMAIL = "anna@gmail.com";
    assert.throws(readConfig, /GOOGLE_CLIENT_ID/);
    process.env.GOOGLE_CLIENT_ID = "x.apps.googleusercontent.com";
    assert.equal(readConfig().adminEmail, "anna@gmail.com");
    process.env.ADMIN_EMAIL = "anna";
    assert.throws(readConfig, /ADMIN_EMAIL/);
  } finally {
    for (const [name, value] of Object.entries({
      GOOGLE_CLIENT_ID,
      ADMIN_EMAIL,
    })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

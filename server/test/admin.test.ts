import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { PNG, recipeForm, startTestApp, type TestApp } from "./helpers";

const ADMIN = "admin@gmail.com";

let app: TestApp;
let cookie: string;

before(async () => {
  app = await startTestApp();
});
after(() => app.stop());
beforeEach(async () => {
  await app.resetHouseholds();
  await app.users.ensureAdmin(ADMIN);
  cookie = (await app.login({ email: ADMIN })).cookie;
});

const send = (method: string, route: string, body?: unknown) =>
  app.send(method, `/api/admin${route}`, { cookie, body });

async function overview() {
  const { status, body } = await send("GET", "");
  assert.equal(status, 200);
  return body;
}

const adminId = async () => (await overview()).households[0].users[0].id;

// Hozzáférés kérése a megadott Google-fiókkal, külön címről.
let ip = 0;
const requestAs = (email: string, extra: object = {}) =>
  app.send("POST", "/api/auth/request", {
    headers: { "x-forwarded-for": `198.51.100.${++ip}` },
    body: {
      credential: JSON.stringify({
        subject: `google-${email}`,
        email,
        emailTrusted: true,
        name: null,
        ...extra,
      }),
    },
  });

test("az admin végpontokat csak az admin érheti el", async () => {
  const id = await app.addUser(2, "bela@gmail.com");
  const bela = await app.login({ email: "bela@gmail.com" });
  const routes: [string, string, unknown?][] = [
    ["GET", ""],
    ["PUT", "/registration", { open: true }],
    ["POST", "/users", { email: "x@gmail.com", household: { id: 2 } }],
    ["PUT", `/users/${id}/active`, { active: false }],
    ["PUT", `/users/${id}/household`, { household: { id: 1 } }],
    ["POST", `/users/${id}/sign-out`],
    ["DELETE", `/users/${id}`],
    ["PUT", "/households/1", { name: "x" }],
    ["PUT", "/households/1/limit", { limit: 5 }],
    ["DELETE", "/households/1"],
    ["POST", "/requests/1/approve", { household: { id: 1 } }],
    ["POST", "/requests/1/reject"],
    ["DELETE", "/requests/1"],
    ["GET", "/nincs-ilyen"],
  ];
  const before = await overview();
  for (const [method, route, body] of routes) {
    for (const [who, status] of [
      [bela.cookie, 403],
      [undefined, 401],
    ] as const) {
      const response = await app.send(method, `/api/admin${route}`, {
        cookie: who,
        body,
      });
      assert.equal(response.status, status, `${method} ${route}`);
    }
  }
  assert.deepEqual(await overview(), before);
  const session = await app.send("GET", "/api/auth/session", {
    cookie: bela.cookie,
  });
  assert.equal(session.body.pendingRequests, 0);
});

test("felvétel új és meglévő háztartásba", async () => {
  const sister = await send("POST", "/users", {
    email: " Hugi@Gmail.com ",
    household: { new: true },
  });
  assert.equal(sister.status, 201);
  const peti = await send("POST", "/users", {
    email: "peti@gmail.com",
    household: { id: 1 },
  });
  assert.equal(peti.status, 201);

  const { households } = await overview();
  assert.deepEqual(
    households.map(
      (household: { name: string; users: { email: string }[] }) => [
        household.name,
        household.users.map((user) => user.email),
      ],
    ),
    [
      ["Anna", [ADMIN, "peti@gmail.com"]],
      ["Béla", []],
      ["Új háztartás", ["hugi@gmail.com"]],
    ],
  );
  const login = await app.login({ email: "hugi@gmail.com" });
  assert.equal(login.body.user.householdId, households[2].id);

  // Hibás kérésnél új háztartás sem marad hátra.
  const attempts: [unknown, number][] = [
    [{ email: "h.ugi@gmail.com", household: { new: true } }, 409],
    [{ email: "nem cím", household: { new: true } }, 400],
    [{ email: "a@gmail.com", household: { new: false } }, 400],
    [{ email: "a@gmail.com", household: { name: "x" } }, 400],
    [{ email: "a@gmail.com", household: { id: 1, new: true } }, 400],
    [{ email: "a@gmail.com", household: { id: 999999 } }, 404],
    [{ email: "a@gmail.com" }, 400],
    [undefined, 400],
  ];
  for (const [body, status] of attempts) {
    const response = await send("POST", "/users", body);
    assert.equal(response.status, status, JSON.stringify(body));
  }
  assert.equal((await overview()).households.length, 3);
});

test("letiltás, engedélyezés, kiléptetés, törlés", async () => {
  const id = await app.addUser(2, "bela@gmail.com");
  const login = async () => app.login({ email: "bela@gmail.com" });
  const works = async (who: string) =>
    (await app.send("GET", "/api/recipes", { cookie: who })).status;

  let bela = await login();
  await login();
  let user = (await overview()).households[1].users[0];
  assert.equal(user.deviceCount, 2);
  assert.ok(Date.now() - new Date(user.lastSeenAt).getTime() < 60_000);

  assert.equal((await send("POST", `/users/${id}/sign-out`)).status, 204);
  assert.equal(await works(bela.cookie), 401);

  bela = await login();
  assert.equal(
    (await send("PUT", `/users/${id}/active`, { active: false })).status,
    204,
  );
  assert.equal(await works(bela.cookie), 401);
  assert.equal((await login()).status, 403);
  await send("PUT", `/users/${id}/active`, { active: true });
  // A letiltás előtti belépés nem éled fel, újra be kell lépni.
  assert.equal(await works(bela.cookie), 401);
  bela = await login();
  assert.equal(await works(bela.cookie), 200);

  assert.equal((await send("DELETE", `/users/${id}`)).status, 204);
  assert.equal(await works(bela.cookie), 401);
  assert.equal((await login()).status, 403);
  assert.equal((await send("DELETE", `/users/${id}`)).status, 404);
  user = (await overview()).households[1];
  assert.deepEqual(user.users, []);
});

test("áthelyezés után az új háztartást látja", async () => {
  const id = await app.addUser(2, "bela@gmail.com");
  await app.send("POST", "/api/recipes", {
    cookie,
    body: recipeForm({ name: "Admin levese" }),
  });
  const old = await app.login({ email: "bela@gmail.com" });
  const moved = await send("PUT", `/users/${id}/household`, {
    household: { id: 1 },
  });
  assert.equal(moved.status, 204);
  assert.equal(
    (await app.send("GET", "/api/recipes", { cookie: old.cookie })).status,
    401,
  );
  const bela = await app.login({ email: "bela@gmail.com" });
  const { body } = await app.send("GET", "/api/recipes", {
    cookie: bela.cookie,
  });
  assert.equal(body[0].name, "Admin levese");

  // Ugyanoda helyezve nem lépteti ki.
  await send("PUT", `/users/${id}/household`, { household: { id: 1 } });
  assert.equal(
    (await app.send("GET", "/api/recipes", { cookie: bela.cookie })).status,
    200,
  );
  assert.equal(
    (await send("PUT", `/users/${id}/household`, { household: { id: 9999 } }))
      .status,
    404,
  );
});

test("az admin nem tudja kizárni saját magát", async () => {
  const id = await adminId();
  const other = await app.login({ email: ADMIN });
  for (const [method, route, body] of [
    ["PUT", `/users/${id}/active`, { active: false }],
    ["PUT", `/users/${id}/household`, { household: { id: 2 } }],
    ["DELETE", `/users/${id}`, undefined],
  ] as const) {
    assert.equal((await send(method, route, body)).status, 409, route);
  }
  // A kiléptetés csak a többi eszközére vonatkozik.
  assert.equal((await send("POST", `/users/${id}/sign-out`)).status, 204);
  await overview();
  const { status } = await app.send("GET", "/api/recipes", {
    cookie: other.cookie,
  });
  assert.equal(status, 401);
});

test("háztartás átnevezése és törlése", async () => {
  assert.equal(
    (await send("PUT", "/households/2", { name: " Béláék " })).status,
    204,
  );
  assert.equal(
    (await send("PUT", "/households/999", { name: "x" })).status,
    404,
  );
  assert.equal((await send("PUT", "/households/2", { name: "" })).status, 400);

  const id = await app.addUser(2, "bela@gmail.com");
  const bela = await app.login({ email: "bela@gmail.com" });
  for (const who of [cookie, bela.cookie]) {
    await app.send("POST", "/api/recipes", {
      cookie: who,
      body: recipeForm(
        { name: "Leves", ingredients: [{ name: "só", quantity: 1 }] },
        PNG,
      ),
    });
  }
  assert.equal((await overview()).households[1].name, "Béláék");
  assert.equal((await overview()).households[1].recipeCount, 1);
  assert.equal(app.uploadedFiles().length, 2);

  // Amíg van tagja, nem törölhető.
  assert.equal((await send("DELETE", "/households/2")).status, 409);
  await send("DELETE", `/users/${id}`);
  assert.equal((await send("DELETE", "/households/2")).status, 204);
  assert.equal((await send("DELETE", "/households/2")).status, 404);
  // A képek törlése a válasz után, a háttérben fejeződik be.
  for (let i = 0; i < 50 && app.uploadedFiles().length !== 1; i++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.equal(app.uploadedFiles().length, 1);

  const after = await overview();
  assert.equal(after.households.length, 1);
  assert.equal(after.households[0].recipeCount, 1);
});

test("alapból nem kérhető hozzáférés", async () => {
  const login = await app.login({ email: "idegen@gmail.com" });
  assert.equal(login.status, 403);
  assert.equal(login.body.request, "denied");
  assert.equal((await requestAs("idegen@gmail.com")).status, 403);
  assert.deepEqual((await overview()).requests, []);
});

test("kérelem beküldése és jóváhagyása", async () => {
  await send("PUT", "/registration", { open: true });
  assert.equal((await overview()).registrationOpen, true);
  const login = () => app.login({ email: "uj@gmail.com" });
  assert.equal((await login()).body.request, "allowed");

  assert.equal(
    (await requestAs("uj@gmail.com", { name: "Új Ember" })).status,
    204,
  );
  assert.equal((await requestAs("uj@gmail.com")).status, 204);
  const { requests } = await overview();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].name, "Új Ember");
  const session = await app.send("GET", "/api/auth/session", { cookie });
  assert.equal(session.body.pendingRequests, 1);

  // Jóváhagyásig nem léphet be.
  const waiting = await login();
  assert.equal(waiting.status, 403);
  assert.equal(waiting.body.request, "pending");
  assert.equal(waiting.setCookie, "");

  const approve = (household: unknown) =>
    send("POST", `/requests/${requests[0].id}/approve`, { household });
  assert.equal((await approve({ id: 9999 })).status, 404);
  assert.equal((await overview()).requests.length, 1);
  assert.equal((await approve({ new: true })).status, 204);
  assert.equal((await approve({ new: true })).status, 404);

  // Csak az a Google-fiók léphet be, amelyik a kérelmet küldte.
  const impostor = await app.login({ email: "uj@gmail.com", subject: "másik" });
  assert.equal(impostor.status, 403);
  const accepted = await login();
  assert.equal(accepted.status, 200);
  const after = await overview();
  assert.equal(after.requests.length, 0);
  assert.equal(after.households.at(-1).users[0].name, null);
});

test("elutasított, letiltott és nem megbízható fiók nem kérhet", async () => {
  await send("PUT", "/registration", { open: true });
  await requestAs("rossz@gmail.com");
  const [{ id }] = (await overview()).requests;
  assert.equal((await send("POST", `/requests/${id}/reject`)).status, 204);
  assert.equal((await send("POST", "/requests/9999/reject")).status, 404);
  assert.equal((await requestAs("rossz@gmail.com")).status, 403);
  assert.equal(
    (await app.login({ email: "rossz@gmail.com" })).body.request,
    "denied",
  );

  await app.addUser(2, "tiltott@gmail.com", false);
  assert.equal((await requestAs("tiltott@gmail.com")).status, 403);
  assert.equal(
    (await requestAs("x@freemail.hu", { emailTrusted: false })).status,
    403,
  );

  // Az elutasított kérelem törlése után újra kérhet.
  assert.equal((await send("DELETE", `/requests/${id}`)).status, 204);
  assert.equal((await requestAs("rossz@gmail.com")).status, 204);
  // Ha közben kézzel felveszik, a kérelme eltűnik.
  await send("POST", "/users", {
    email: "rossz@gmail.com",
    household: { id: 1 },
  });
  assert.equal((await overview()).requests.length, 0);
});

test("a kérelmek száma korlátozott", async () => {
  await send("PUT", "/registration", { open: true });
  await app.pool.query(
    `INSERT INTO access_requests (provider, subject, email, email_key)
     SELECT 'google', 's' || n, n || '@gmail.com', n || '@gmail.com'
     FROM generate_series(1, 50) n`,
  );
  assert.equal((await requestAs("sokadik@gmail.com")).status, 503);

  const statuses: number[] = [];
  for (let i = 0; i < 6; i++) {
    const response = await app.send("POST", "/api/auth/request", {
      headers: { "x-forwarded-for": "203.0.113.9" },
      body: { credential: "nem google" },
    });
    statuses.push(response.status);
  }
  assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429]);
});

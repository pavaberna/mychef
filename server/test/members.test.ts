import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { startTestApp, type TestApp } from "./helpers";

const ADMIN = "admin@gmail.com";

let app: TestApp;
let admin: string;

before(async () => {
  app = await startTestApp();
});
after(() => app.stop());
beforeEach(async () => {
  await app.resetHouseholds();
  await app.users.ensureAdmin(ADMIN);
  admin = (await app.login({ email: ADMIN })).cookie;
});

const asAdmin = (method: string, route: string, body?: unknown) =>
  app.send(method, `/api/admin${route}`, { cookie: admin, body });

// Az admin által új háztartásba felvett, belépett felhasználó.
async function newcomer(email = "hugi@gmail.com", limit = 1) {
  const { body } = await asAdmin("POST", "/users", {
    email,
    household: { new: true },
  });
  const { cookie, body: login } = await app.login({ email });
  const householdId = login.user.householdId as number;
  if (limit !== 1) {
    const { status } = await asAdmin(
      "PUT",
      `/households/${householdId}/limit`,
      { limit },
    );
    assert.equal(status, 204);
  }
  return {
    id: body.id as number,
    householdId,
    needsSetup: login.user.needsSetup as boolean,
    send: (method: string, route = "", data?: unknown) =>
      app.send(method, `/api/household${route}`, { cookie, body: data }),
    needsSetupNow: async () =>
      (await app.send("GET", "/api/auth/session", { cookie })).body.user
        .needsSetup as boolean,
  };
}

test("az első belépéskor a háztartás kezelője a varázslót kapja", async () => {
  const hugi = await newcomer();
  assert.equal(hugi.needsSetup, true);
  assert.equal((await hugi.send("PUT", "", { name: "  " })).status, 400);
  assert.equal(await hugi.needsSetupNow(), true);
  assert.equal(
    (await hugi.send("PUT", "", { name: " Hugi konyhája " })).status,
    204,
  );
  assert.equal(await hugi.needsSetupNow(), false);
  const { body } = await hugi.send("GET");
  assert.equal(body.name, "Hugi konyhája");
  assert.equal(body.inviteLimit, 1);
  assert.equal(body.members.length, 1);
  assert.equal(body.members[0].isOwner, true);

  // Friss telepítésnél az admin is, a meglévő háztartáshoz csatlakozó tag nem.
  const session = await app.send("GET", "/api/auth/session", { cookie: admin });
  assert.equal(session.body.user.needsSetup, true);
  await asAdmin("POST", "/users", {
    email: "peti@gmail.com",
    household: { id: 1 },
  });
  const peti = await app.login({ email: "peti@gmail.com" });
  assert.equal(peti.body.user.needsSetup, false);
});

test("a tagkereten belül vehet fel és távolíthat el tagot", async () => {
  const hugi = await newcomer("hugi@gmail.com", 0);
  const add = (email: string) => hugi.send("POST", "/members", { email });
  assert.equal((await add("xy@gmail.com")).status, 409);

  await asAdmin("PUT", `/households/${hugi.householdId}/limit`, { limit: 1 });
  for (const wrong of ["", "nem cím", undefined]) {
    assert.equal((await add(wrong as string)).status, 400);
  }
  // Aki máshol már tag, azt nem veheti át.
  assert.equal((await add(ADMIN)).status, 409);

  const added = await add(" XY@gmail.com ");
  assert.equal(added.status, 201);
  assert.equal((await add("z@gmail.com")).status, 409);
  const xy = await app.login({ email: "xy@gmail.com" });
  assert.equal(xy.body.user.householdId, hugi.householdId);
  assert.equal(xy.body.user.isAdmin, false);

  const removed = await hugi.send("DELETE", `/members/${added.body.id}`);
  assert.equal(removed.status, 204);
  const recipes = await app.send("GET", "/api/recipes", { cookie: xy.cookie });
  assert.equal(recipes.status, 401);
  assert.equal((await add("z@gmail.com")).status, 201);
});

test("egyszerre érkező kérésekkel sem léphető túl a keret", async () => {
  const hugi = await newcomer("hugi@gmail.com", 2);
  const results = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      hugi.send("POST", "/members", { email: `tag${i}@gmail.com` }),
    ),
  );
  const statuses = results.map((result) => result.status).sort();
  assert.deepEqual(statuses, [201, 201, 409, 409, 409, 409, 409, 409]);
  assert.equal((await hugi.send("GET")).body.members.length, 3);
});

test("a sima tag csak megnézheti a háztartást", async () => {
  const hugi = await newcomer("hugi@gmail.com", 3);
  const { body } = await hugi.send("POST", "/members", {
    email: "xy@gmail.com",
  });
  const { cookie } = await app.login({ email: "xy@gmail.com" });
  const asMember = (method: string, route = "", data?: unknown) =>
    app.send(method, `/api/household${route}`, { cookie, body: data });

  assert.equal((await asMember("GET")).body.members.length, 2);
  for (const [method, route, data] of [
    ["PUT", "", { name: "x" }],
    ["POST", "/members", { email: "z@gmail.com" }],
    ["DELETE", `/members/${hugi.id}`, undefined],
    ["DELETE", `/members/${body.id}`, undefined],
  ] as const) {
    assert.equal((await asMember(method, route, data)).status, 403, route);
  }
  for (const [method, route] of [
    ["GET", ""],
    ["PUT", ""],
    ["POST", "/members"],
    ["DELETE", `/members/${body.id}`],
  ] as const) {
    const { status } = await app.send(method, `/api/household${route}`);
    assert.equal(status, 401);
  }
});

test("más háztartás tagja, az admin és a letiltott tag nem távolítható el", async () => {
  const hugi = await newcomer("hugi@gmail.com", 2);
  const bela = await newcomer("bela@gmail.com");
  assert.equal((await hugi.send("DELETE", `/members/${bela.id}`)).status, 404);
  assert.equal((await hugi.send("DELETE", `/members/${hugi.id}`)).status, 409);
  assert.equal((await bela.send("GET")).body.members.length, 1);

  const { body } = await hugi.send("POST", "/members", {
    email: "xy@gmail.com",
  });
  await asAdmin("PUT", `/users/${body.id}/active`, { active: false });
  assert.equal((await hugi.send("DELETE", `/members/${body.id}`)).status, 409);

  // Az admin egy olyan háztartás tagja, amelyiknek más a kezelője.
  await app.pool.query("UPDATE users SET is_owner = false WHERE is_admin");
  await app.pool.query("UPDATE users SET household_id = $1 WHERE is_admin", [
    hugi.householdId,
  ]);
  const { rows } = await app.pool.query("SELECT id FROM users WHERE is_admin");
  assert.equal(
    (await hugi.send("DELETE", `/members/${rows[0].id}`)).status,
    409,
  );
});

test("az admin állítja a keretet, és ő túl is lépheti", async () => {
  const hugi = await newcomer();
  const setLimit = async (limit: unknown) =>
    (await asAdmin("PUT", `/households/${hugi.householdId}/limit`, { limit }))
      .status;
  for (const wrong of [-1, 21, 1.5, "2", null]) {
    assert.equal(await setLimit(wrong), 400, String(wrong));
  }
  await asAdmin("POST", "/users", {
    email: "xy@gmail.com",
    household: { id: hugi.householdId },
  });
  assert.equal((await hugi.send("GET")).body.inviteLimit, 1);
  await asAdmin("POST", "/users", {
    email: "z@gmail.com",
    household: { id: hugi.householdId },
  });
  assert.equal((await hugi.send("GET")).body.inviteLimit, 2);
  assert.equal(await setLimit(1), 409);
  assert.equal(await setLimit(5), 204);
  assert.equal(
    (await asAdmin("PUT", "/households/9999/limit", { limit: 2 })).status,
    404,
  );
});

test("ha a kezelő elmegy, a következő tag veszi át", async () => {
  const hugi = await newcomer("hugi@gmail.com", 3);
  await hugi.send("PUT", "", { name: "Hugiék" });
  await hugi.send("POST", "/members", { email: "xy@gmail.com" });
  await hugi.send("POST", "/members", { email: "z@gmail.com" });

  const owners = async () => {
    const { body } = await asAdmin("GET", "");
    return Object.fromEntries(
      body.households.map(
        (household: {
          id: number;
          users: { email: string; isOwner: boolean }[];
        }) => [
          household.id,
          household.users.filter((u) => u.isOwner).map((u) => u.email),
        ],
      ),
    );
  };
  await asAdmin("PUT", `/users/${hugi.id}/household`, {
    household: { new: true },
  });
  let all = await owners();
  assert.deepEqual(all[hugi.householdId], ["xy@gmail.com"]);
  // Új háztartásba kerülve ő a kezelő, és újra a varázslót kapja.
  const again = await app.login({ email: "hugi@gmail.com" });
  assert.equal(again.body.user.needsSetup, true);
  assert.deepEqual(all[again.body.user.householdId], ["hugi@gmail.com"]);

  const { rows } = await app.pool.query(
    "SELECT id FROM users WHERE email = 'xy@gmail.com'",
  );
  await asAdmin("DELETE", `/users/${rows[0].id}`);
  all = await owners();
  assert.deepEqual(all[hugi.householdId], ["z@gmail.com"]);
});

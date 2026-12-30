import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { todayString } from "../src/today";
import { recipeForm, startTestApp, type TestApp } from "./helpers";

let app: TestApp;

before(async () => {
  app = await startTestApp();
});
after(() => app.stop());
beforeEach(() =>
  app.pool.query(
    "TRUNCATE recipes, ingredients, shopping_custom RESTART IDENTITY CASCADE",
  ),
);

const today = todayString();
function daysFromToday(count: number) {
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

const FLOUR = { name: "liszt", quantity: 200, unit: "g" };

async function planned(name: string, planDate: string | null) {
  const { body } = await app.request(
    "POST",
    "/api/recipes",
    recipeForm({ name, ingredients: [FLOUR] }),
  );
  await app.request("POST", `/api/meal-plan/${body.id}`);
  await app.request("PUT", `/api/meal-plan/${body.id}`, { planDate });
  return body.id as number;
}

const plan = async () => (await app.request("GET", "/api/meal-plan")).body;
const cookedDates = async (id: number) =>
  (await app.request("GET", "/api/recipes")).body.find(
    (recipe: { id: number }) => recipe.id === id,
  ).cooked_dates as string[];
const list = async () =>
  (await app.request("GET", "/api/shopping-list")).body.items.map(
    (item: Record<string, unknown>) => [item.name, item.quantity, item.unit],
  );

test("a nap magyar idő szerint vált, télen és nyáron is", () => {
  assert.equal(todayString(new Date("2026-12-23T22:59:00Z")), "2026-12-23");
  assert.equal(todayString(new Date("2026-12-23T23:00:00Z")), "2026-12-24");
  assert.equal(todayString(new Date("2026-07-01T21:59:00Z")), "2026-07-01");
  assert.equal(todayString(new Date("2026-07-01T22:00:00Z")), "2026-07-02");
});

test("a lejárt terv kikerül a menüből és bekerül a naplóba", async () => {
  const past = await planned("Tegnapi", daysFromToday(-1));
  assert.deepEqual(await plan(), []);
  assert.deepEqual(await cookedDates(past), [daysFromToday(-1)]);
  assert.deepEqual(await list(), []);
});

test("a mai, a jövőbeli és a nap nélküli terv bent marad", async () => {
  const ids = [
    await planned("Mai", today),
    await planned("Holnapi", daysFromToday(1)),
    await planned("Nap nélküli", null),
  ];
  assert.deepEqual(
    (await plan()).map((entry: { recipe_id: number }) => entry.recipe_id),
    ids,
  );
  for (const id of ids) assert.deepEqual(await cookedDates(id), []);
});

test("egyszerre érkező kérések sem duplázzák vagy vesztik el a naplót", async () => {
  const id = await planned("A", today);
  await app.pool.query("UPDATE meal_plan SET plan_date = $1", [
    daysFromToday(-3),
  ]);
  const responses = await Promise.all(
    Array.from({ length: 10 }, () => app.request("GET", "/api/meal-plan")),
  );
  for (const response of responses) assert.deepEqual(response.body, []);
  assert.deepEqual(await cookedDates(id), [daysFromToday(-3)]);
});

test("lejárat után újra betervezhető", async () => {
  const id = await planned("A", daysFromToday(-2));
  await plan();
  await app.request("POST", `/api/meal-plan/${id}`);
  assert.deepEqual(await plan(), [{ recipe_id: id, plan_date: null }]);
  assert.deepEqual(await list(), [["liszt", 20, "dkg"]]);
});

test("nap kézi felvétele és törlése, a legutóbbi van elöl", async () => {
  const id = await planned("A", null);
  const url = (date: string) => `/api/recipes/${id}/cooked/${date}`;
  for (const date of ["2026-11-02", today, "2026-12-05", "2026-11-02"]) {
    assert.equal((await app.request("PUT", url(date))).status, 204);
  }
  assert.deepEqual(await cookedDates(id), [today, "2026-12-05", "2026-11-02"]);
  assert.equal((await app.request("DELETE", url("2026-12-05"))).status, 204);
  assert.deepEqual(await cookedDates(id), [today, "2026-11-02"]);

  assert.equal((await app.request("PUT", url(daysFromToday(1)))).status, 400);
  assert.equal((await app.request("PUT", url("2026-02-30"))).status, 400);
  assert.equal((await app.request("PUT", url("0026-01-01"))).status, 400);
  assert.equal(
    (await app.request("PUT", "/api/recipes/99999/cooked/2026-12-01")).status,
    404,
  );
});

test("a recept törlésével a naplója is törlődik", async () => {
  const id = await planned("A", daysFromToday(-1));
  await plan();
  assert.equal((await app.request("DELETE", `/api/recipes/${id}`)).status, 204);
  const { rows } = await app.pool.query("SELECT 1 FROM cook_log");
  assert.equal(rows.length, 0);
});

test("lejáratkor a felfelé átírt mennyiség is eltűnik, a saját tétel marad", async () => {
  await planned("A", today);
  const [item] = (await app.request("GET", "/api/shopping-list")).body.items;
  const url = `/api/shopping-list/items/${item.id}`;
  const expire = () =>
    app.pool.query("UPDATE meal_plan SET plan_date = $1", [daysFromToday(-1)]);

  await app.request("PUT", url, { quantity: 500, unit: "g" });
  assert.deepEqual(await list(), [["liszt", 50, "dkg"]]);
  await expire();
  assert.deepEqual(await list(), []);

  await planned("B", today);
  await app.request("POST", "/api/shopping-list/custom", {
    name: "liszt",
    quantity: 1,
    unit: "kg",
  });
  assert.deepEqual(await list(), [["liszt", 1.2, "kg"]]);
  await app.request("PUT", url, { quantity: 1.5, unit: "kg" });
  await expire();
  assert.deepEqual(await list(), [["liszt", 1, "kg"]]);

  // Már csak saját tétel: ha átírja, az új mennyiség marad meg.
  await app.request("PUT", url, { quantity: 2, unit: "kg" });
  const id = await planned("C", null);
  assert.deepEqual(await list(), [["liszt", 2.2, "kg"]]);
  await app.request("DELETE", `/api/meal-plan/${id}`);
  assert.deepEqual(await list(), [["liszt", 2, "kg"]]);
});

test("a migráció újraindításkor nem fut le még egyszer", async () => {
  await app.migrate();
  await Promise.all([app.migrate(), app.migrate()]);
  const { rows } = await app.pool.query(
    "SELECT name FROM schema_migrations ORDER BY name",
  );
  assert.deepEqual(
    rows.map((row) => row.name),
    [
      "001_alap.sql",
      "002_fozesi_naplo.sql",
      "003_haztartasok.sql",
      "004_felhasznalok.sql",
      "005_admin.sql",
      "006_tagkeret.sql",
      "007_felveheto_tagok.sql",
      "008_kepek.sql",
    ],
  );
});

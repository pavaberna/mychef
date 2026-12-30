import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { recipeForm, startTestApp, type TestApp } from "./helpers";

let app: TestApp;

before(async () => {
  app = await startTestApp();
});
after(() => app.stop());
beforeEach(() =>
  app.pool.query(
    "TRUNCATE recipes, ingredients, shopping_custom, custom_units RESTART IDENTITY CASCADE",
  ),
);

async function planned(
  name: string,
  ingredients: { name: string; quantity?: number; unit?: string }[],
): Promise<number> {
  const { body } = await app.request(
    "POST",
    "/api/recipes",
    recipeForm({ name, ingredients }),
  );
  const added = await app.request("POST", `/api/meal-plan/${body.id}`);
  assert.equal(added.status, 204);
  return body.id;
}

async function list() {
  return (await app.request("GET", "/api/shopping-list")).body as {
    items: {
      type: string;
      id: number;
      name: string;
      quantity: number | null;
      unit: string | null;
    }[];
    removedCount: number;
  };
}

const summary = async () =>
  (await list()).items.map((item) => [item.name, item.quantity, item.unit]);

test("összeadja és átváltja a mennyiségeket", async () => {
  await planned("A", [
    { name: "liszt", quantity: 800, unit: "g" },
    { name: "tej", quantity: 5, unit: "dl" },
    { name: "só" },
  ]);
  await planned("B", [
    { name: "liszt", quantity: 30, unit: "dkg" },
    { name: "tej", quantity: 1, unit: "l" },
    { name: "só", quantity: 1, unit: "tk" },
  ]);
  assert.deepEqual(await summary(), [
    ["liszt", 1.1, "kg"],
    ["só", null, null],
    ["tej", 1.5, "l"],
  ]);
});

test("a mennyiség nélküli hozzávaló nem jelenik meg kétszer", async () => {
  await planned("A", [{ name: "só" }, { name: "tojás", quantity: 3 }]);
  await planned("B", [
    { name: "só", quantity: 1, unit: "tk" },
    { name: "tojás", quantity: 1, unit: "ek" },
  ]);
  assert.deepEqual(await summary(), [
    ["só", null, null],
    ["tojás", 3, null],
  ]);
});

test("ugyanaz a recept kétszer hozzáadva is egyszer számít", async () => {
  const id = await planned("A", [{ name: "tojás", quantity: 3, unit: "db" }]);
  await app.request("POST", `/api/meal-plan/${id}`);
  assert.deepEqual(await summary(), [["tojás", 3, "db"]]);
});

test("levétel és visszaállítás", async () => {
  await planned("A", [{ name: "liszt", quantity: 200, unit: "g" }]);
  const { items } = await list();
  await app.request("DELETE", `/api/shopping-list/items/${items[0].id}`);
  assert.deepEqual(await list(), { items: [], removedCount: 1 });
  await app.request("DELETE", "/api/shopping-list/removed");
  assert.deepEqual(await summary(), [["liszt", 20, "dkg"]]);
});

test("a 0-ra állított tétel visszahozható", async () => {
  await planned("A", [{ name: "liszt", quantity: 200, unit: "g" }]);
  const { items } = await list();
  const url = `/api/shopping-list/items/${items[0].id}`;
  await app.request("PUT", url, { quantity: 0, unit: "g" });
  assert.deepEqual(await list(), { items: [], removedCount: 1 });
  await app.request("DELETE", "/api/shopping-list/removed");
  assert.deepEqual(await summary(), [["liszt", 20, "dkg"]]);
});

test("az átírt mennyiség megmarad, és a menüből kivéve eltűnik", async () => {
  const id = await planned("A", [{ name: "liszt", quantity: 200, unit: "g" }]);
  const { items } = await list();
  const url = `/api/shopping-list/items/${items[0].id}`;
  await app.request("PUT", url, { quantity: 15, unit: "dkg" });
  assert.deepEqual(await summary(), [["liszt", 15, "dkg"]]);

  await app.request("DELETE", `/api/meal-plan/${id}`);
  assert.deepEqual(await summary(), []);
  await app.request("POST", `/api/meal-plan/${id}`);
  assert.deepEqual(await summary(), [["liszt", 20, "dkg"]]);
});

test("a receptből kivett hozzávaló régi módosítása nem marad meg", async () => {
  const flour = { name: "liszt", quantity: 200, unit: "g" };
  const id = await planned("A", [flour]);
  const { items } = await list();
  await app.request("PUT", `/api/shopping-list/items/${items[0].id}`, {
    quantity: 50,
    unit: "g",
  });

  const update = (ingredients: (typeof flour)[]) =>
    app.request(
      "PUT",
      `/api/recipes/${id}`,
      recipeForm({ name: "A", ingredients }),
    );
  assert.equal((await update([])).status, 204);
  assert.equal((await update([flour])).status, 204);
  assert.deepEqual(await summary(), [["liszt", 20, "dkg"]]);
});

test("saját tétel: hozzáadás, összevonás, módosítás, törlés", async () => {
  await planned("A", [{ name: "liszt", quantity: 200, unit: "g" }]);
  const add = (body: unknown) =>
    app.request("POST", "/api/shopping-list/custom", body);

  await add({ name: "Liszt", quantity: 1, unit: "kg" });
  await add({ name: "Szalvéta", quantity: null, unit: null });
  await add({ name: "sör", quantity: 2, unit: "db" });
  await add({ name: "Sör", quantity: 4, unit: "db" });
  assert.deepEqual(await summary(), [
    ["liszt", 1.2, "kg"],
    ["Szalvéta", null, null],
    ["sör", 6, "db"],
  ]);

  const beer = (await list()).items[2];
  const url = `/api/shopping-list/custom/${beer.id}`;
  assert.equal(
    (await app.request("PUT", url, { quantity: 1, unit: "csomag" })).status,
    204,
  );
  assert.deepEqual((await summary())[2], ["sör", 1, "csomag"]);
  assert.equal((await app.request("DELETE", url)).status, 204);
  assert.equal(
    (await app.request("PUT", url, { quantity: 1, unit: null })).status,
    404,
  );
});

test("a sorrend megmarad, a közben törölt tétel nem okoz hibát", async () => {
  await planned("A", [{ name: "alma" }, { name: "banán" }]);
  await app.request("POST", "/api/shopping-list/custom", { name: "Citrom" });
  const { items } = await list();
  const response = await app.request("PUT", "/api/shopping-list/order", {
    items: [
      ...[...items].reverse().map(({ type, id }) => ({ type, id })),
      { type: "ingredient", id: 99999 },
      { type: "custom", id: 99999 },
    ],
  });
  assert.equal(response.status, 204);
  assert.deepEqual(
    (await summary()).map(([name]) => name),
    ["Citrom", "banán", "alma"],
  );
});

test("menütervező: nap beállítása és törlése", async () => {
  const id = await planned("A", []);
  const url = `/api/meal-plan/${id}`;
  await app.request("PUT", url, { planDate: "2026-12-31" });
  assert.deepEqual((await app.request("GET", "/api/meal-plan")).body, [
    { recipe_id: id, plan_date: "2026-12-31" },
  ]);
  await app.request("PUT", url, { planDate: null });
  assert.deepEqual((await app.request("GET", "/api/meal-plan")).body, [
    { recipe_id: id, plan_date: null },
  ]);
  await app.request("DELETE", url);
  assert.equal((await app.request("PUT", url, { planDate: null })).status, 404);
});

test("hibás kérésekre 4xx a válasz", async () => {
  const id = await planned("A", [{ name: "só", quantity: 1, unit: "g" }]);
  const wrong: [string, string, unknown, number][] = [
    ["PUT", `/api/meal-plan/${id}`, { planDate: "2026-02-30" }, 400],
    ["PUT", `/api/meal-plan/${id}`, { planDate: "holnap" }, 400],
    ["PUT", `/api/meal-plan/${id}`, {}, 400],
    ["POST", "/api/meal-plan/99999", undefined, 404],
    ["DELETE", "/api/shopping-list/items/99999", undefined, 404],
    ["PUT", "/api/shopping-list/items/1", { quantity: null }, 400],
    ["PUT", "/api/shopping-list/items/1", { quantity: "sok" }, 400],
    ["PUT", "/api/shopping-list/items/99999", { quantity: 1 }, 404],
    ["PUT", "/api/shopping-list/order", {}, 400],
    ["PUT", "/api/shopping-list/order", { items: [{ type: "x", id: 1 }] }, 400],
    ["POST", "/api/shopping-list/custom", { name: " " }, 400],
    ["POST", "/api/shopping-list/custom", undefined, 400],
    [
      "POST",
      "/api/shopping-list/custom",
      { name: "a", unit: "x".repeat(21) },
      400,
    ],
    ["POST", "/api/units", { name: "x".repeat(21) }, 400],
  ];
  for (const [method, route, body, status] of wrong) {
    const response = await app.request(method, route, body);
    assert.equal(
      response.status,
      status,
      `${method} ${route} ${JSON.stringify(body)}`,
    );
    assert.ok(response.body.error);
  }
});

test("a használt saját mértékegység nem törölhető", async () => {
  await app.request("POST", "/api/units", { name: " Üveg " });
  assert.deepEqual((await app.request("GET", "/api/units")).body, ["üveg"]);

  const id = await planned("Lecsó", [
    { name: "bor", quantity: 1, unit: "üveg" },
  ]);
  const url = `/api/units/${encodeURIComponent("üveg")}`;
  const used = await app.request("DELETE", url);
  assert.equal(used.status, 409);
  assert.match(used.body.error, /Lecsó/);

  await app.request("DELETE", `/api/recipes/${id}`);
  assert.equal((await app.request("DELETE", url)).status, 204);
  assert.deepEqual((await app.request("GET", "/api/units")).body, []);
});

import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { Client } from "pg";
import { PNG, recipeForm, startTestApp, type TestApp } from "./helpers";

const ANNA = 1;
const BELA = 2;
const TABLES = [
  "recipes",
  "ingredients",
  "recipe_ingredients",
  "meal_plan",
  "cook_log",
  "custom_units",
  "shopping_removed",
  "shopping_custom",
  "shopping_order",
  "shopping_adjustment",
  "shopping_bought",
];

const AUTH_TABLES = [
  "users",
  "user_identities",
  "sessions",
  "app_settings",
  "access_requests",
];

let app: TestApp;

before(async () => {
  app = await startTestApp();
});
after(() => app.stop());
beforeEach(() => app.resetHouseholds());

async function fill(household: number, name: string) {
  const send = async (method: string, route: string, body?: unknown) => {
    const response = await app.requestAs(household, method, route, body);
    assert.ok(response.status < 300, `${method} ${route}: ${response.status}`);
    return response.body;
  };
  const recipe = await send(
    "POST",
    "/api/recipes",
    recipeForm(
      {
        name,
        ingredients: [
          { name: "liszt", quantity: 200, unit: "g" },
          { name: "só", quantity: 5, unit: "g" },
        ],
      },
      PNG,
    ),
  );
  await send("POST", `/api/meal-plan/${recipe.id}`);
  await send("PUT", `/api/recipes/${recipe.id}/cooked/2026-12-01`);
  await send("POST", "/api/units", { name: "üveg" });
  await send("POST", "/api/shopping-list/custom", { name: `${name} tétele` });
  const { items } = await send("GET", "/api/shopping-list");
  const flour = items.find((item: { name: string }) => item.name === "liszt");
  const salt = items.find((item: { name: string }) => item.name === "só");
  const custom = items.find((item: { type: string }) => item.type === "custom");
  await send("PUT", `/api/shopping-list/items/${flour.id}`, {
    quantity: 1,
    unit: "kg",
  });
  await send(
    "DELETE",
    `/api/shopping-list/items/${salt.id}?group=${encodeURIComponent(salt.group)}`,
  );
  await send("PUT", "/api/shopping-list/order", {
    items: [custom, flour].map(({ type, id }) => ({ type, id })),
  });
  return {
    recipeId: recipe.id as number,
    image: recipe.image_path as string,
    flourId: flour.id as number,
    saltId: salt.id as number,
    customId: custom.id as number,
  };
}

async function snapshot(household: number) {
  const rows: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    const result = await app.pool.query(
      `SELECT * FROM ${table} WHERE household_id = $1 ORDER BY ${table}::text`,
      [household],
    );
    rows[table] = result.rows;
  }
  return rows;
}

test("minden tábla szét van választva háztartásokra", async () => {
  const { rows } = await app.pool.query(`
    SELECT c.relname AS name, c.relrowsecurity AS secured,
      (SELECT count(*)::int FROM pg_policy WHERE polrelid = c.oid) AS policies
    FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
      AND c.relname <> 'schema_migrations'
    ORDER BY c.relname`);
  assert.deepEqual(
    rows.map((row) => row.name),
    [...TABLES, ...AUTH_TABLES, "households"].sort(),
  );
  for (const row of rows) {
    assert.ok(row.secured && row.policies > 0, `${row.name} nincs védve`);
  }
});

test("egy új háztartás üresen indul", async () => {
  await fill(ANNA, "Anna receptje");
  for (const route of ["recipes", "ingredients", "units", "meal-plan"]) {
    const { body } = await app.requestAs(BELA, "GET", `/api/${route}`);
    assert.deepEqual(body, [], route);
  }
  const list = await app.requestAs(BELA, "GET", "/api/shopping-list");
  assert.deepEqual(list.body, { items: [], removedCount: 0 });
});

test("ugyanaz a hozzávaló és mértékegység mindkét háztartásban lehet", async () => {
  const anna = await fill(ANNA, "Anna receptje");
  const bela = await fill(BELA, "Béla receptje");
  assert.notEqual(anna.flourId, bela.flourId);
  const { body } = await app.requestAs(BELA, "GET", "/api/recipes");
  assert.deepEqual(
    body.map((recipe: { name: string }) => recipe.name),
    ["Béla receptje"],
  );
});

test("idegen azonosítóval semmi nem érhető el és nem változtatható meg", async () => {
  const anna = await fill(ANNA, "Anna receptje");
  await fill(BELA, "Béla receptje");
  const before = await snapshot(ANNA);

  const attempts: [string, string, unknown, number][] = [
    ["GET", anna.image, undefined, 404],
    [
      "PUT",
      `/api/recipes/${anna.recipeId}`,
      recipeForm({ name: "X" }, PNG),
      404,
    ],
    ["DELETE", `/api/recipes/${anna.recipeId}`, undefined, 404],
    ["PUT", `/api/recipes/${anna.recipeId}/cooked/2026-12-01`, undefined, 404],
    ["PUT", `/api/recipes/${anna.recipeId}/cooked/2026-12-02`, undefined, 404],
    [
      "DELETE",
      `/api/recipes/${anna.recipeId}/cooked/2026-12-01`,
      undefined,
      204,
    ],
    ["POST", `/api/meal-plan/${anna.recipeId}`, undefined, 404],
    ["PUT", `/api/meal-plan/${anna.recipeId}`, { planDate: null }, 404],
    ["DELETE", `/api/meal-plan/${anna.recipeId}`, undefined, 204],
    [
      "PUT",
      `/api/shopping-list/items/${anna.flourId}`,
      { quantity: 9, unit: "g" },
      404,
    ],
    [
      "PUT",
      `/api/shopping-list/items/${anna.flourId}`,
      { quantity: 0, unit: "g" },
      404,
    ],
    [
      "DELETE",
      `/api/shopping-list/items/${anna.flourId}?group=db`,
      undefined,
      404,
    ],
    ["DELETE", "/api/shopping-list/bought", undefined, 204],
    ...[true, false].map((bought): [string, string, unknown, number] => [
      "PUT",
      "/api/shopping-list/bought",
      {
        type: "ingredient",
        id: anna.flourId,
        group: "tömeg",
        quantity: 1,
        unit: "g",
        bought,
      },
      bought ? 404 : 204,
    ]),
    [
      "PUT",
      "/api/shopping-list/bought",
      { type: "custom", id: anna.customId, group: "", bought: true },
      404,
    ],
    [
      "DELETE",
      `/api/shopping-list/items/${anna.saltId}?group=`,
      undefined,
      404,
    ],
    ["PUT", `/api/shopping-list/custom/${anna.customId}`, { quantity: 9 }, 404],
    ["DELETE", `/api/shopping-list/custom/${anna.customId}`, undefined, 204],
    ["DELETE", "/api/shopping-list/removed", undefined, 204],
    [
      "PUT",
      "/api/shopping-list/order",
      {
        items: [
          { type: "ingredient", id: anna.flourId },
          { type: "custom", id: anna.customId },
        ],
      },
      204,
    ],
    ["DELETE", `/api/units/${encodeURIComponent("üveg")}`, undefined, 204],
  ];
  for (const [method, route, body, status] of attempts) {
    const response = await app.requestAs(BELA, method, route, body);
    assert.equal(response.status, status, `${method} ${route}`);
  }

  assert.deepEqual(await snapshot(ANNA), before);
  assert.equal((await app.requestAs(ANNA, "GET", anna.image)).status, 200);
});

test("egyszerre érkező kérések sem keverednek össze", async () => {
  await fill(ANNA, "Anna receptje");
  await fill(BELA, "Béla receptje");
  const names = await Promise.all(
    Array.from({ length: 200 }, async (_, index) => {
      const household = index % 2 ? ANNA : BELA;
      const { body } = await app.requestAs(household, "GET", "/api/recipes");
      return [
        household,
        ...body.map((recipe: { name: string }) => recipe.name),
      ];
    }),
  );
  for (const [household, ...recipes] of names) {
    assert.deepEqual(recipes, [
      household === ANNA ? "Anna receptje" : "Béla receptje",
    ]);
  }
});

test("a védelem az adatbázisban is él, hibás kód esetén is", async () => {
  const anna = await fill(ANNA, "Anna receptje");
  const raw = new Client({ ...app.db.adminConfig, ...app.db.appRole });
  await raw.connect();
  try {
    for (const table of [...TABLES, ...AUTH_TABLES, "households"]) {
      const { rows } = await raw.query(`SELECT * FROM ${table}`);
      assert.equal(rows.length, 0, table);
    }
    await assert.rejects(raw.query("INSERT INTO recipes (name) VALUES ('x')"));

    await raw.query("SELECT set_config('app.household_id', '2', false)");
    for (const table of TABLES) {
      const { rows } = await raw.query(`SELECT * FROM ${table}`);
      assert.equal(rows.length, 0, table);
      const deleted = await raw.query(`DELETE FROM ${table}`);
      assert.equal(deleted.rowCount, 0, table);
    }
    await assert.rejects(
      raw.query("INSERT INTO recipes (name, household_id) VALUES ('x', 1)"),
      /row-level security/,
    );
    await assert.rejects(
      raw.query("INSERT INTO meal_plan (recipe_id) VALUES ($1)", [
        anna.recipeId,
      ]),
      /foreign key/,
    );
    await assert.rejects(
      raw.query("SELECT * FROM schema_migrations"),
      /denied/,
    );
    await assert.rejects(raw.query("SET ROLE mychef_test"), /denied/);
    await assert.rejects(
      raw.query("ALTER TABLE recipes DISABLE ROW LEVEL SECURITY"),
      /owner/,
    );
  } finally {
    await raw.end();
  }
});

test("egy háztartás törlése csak a saját adatait viszi", async () => {
  await fill(ANNA, "Anna receptje");
  await fill(BELA, "Béla receptje");
  const before = await snapshot(ANNA);
  await assert.rejects(
    app.pool.query("DELETE FROM households WHERE id = 2"),
    /foreign key/,
  );
  await app.pool.query("DELETE FROM users WHERE household_id = 2");
  await app.pool.query("DELETE FROM households WHERE id = 2");
  assert.deepEqual(await snapshot(ANNA), before);
  for (const rows of Object.values(await snapshot(BELA))) {
    assert.equal(rows.length, 0);
  }
});

test("a tranzakció hibánál mindent visszavon", async () => {
  const db = app.db.householdDb(ANNA);
  await assert.rejects(
    db.transaction(async (client) => {
      await client.query("INSERT INTO custom_units (name) VALUES ('doboz')");
      throw new Error("megszakítva");
    }),
    /megszakítva/,
  );
  const { rows } = await db.query("SELECT * FROM custom_units");
  assert.equal(rows.length, 0);
  await fill(ANNA, "Anna receptje");
  const recipes = await app.db.authDb.query("SELECT * FROM recipes");
  assert.equal(recipes.rows.length, 0);
  for (const wrong of [0, -1, Number.NaN, 1.5]) {
    assert.throws(() => app.db.householdDb(wrong));
  }
});

import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, test } from "node:test";
import { PNG, recipeForm, startTestApp, type TestApp } from "./helpers";

let app: TestApp;

before(async () => {
  app = await startTestApp();
});
after(() => app.stop());
beforeEach(async () => {
  for (const recipe of (await app.request("GET", "/api/recipes")).body) {
    await app.request("DELETE", `/api/recipes/${recipe.id}`);
  }
});

async function create(...args: Parameters<typeof recipeForm>) {
  const response = await app.request(
    "POST",
    "/api/recipes",
    recipeForm(...args),
  );
  assert.equal(response.status, 201, JSON.stringify(response.body));
  return response.body;
}

async function getRecipe(id: number) {
  const { body } = await app.request("GET", "/api/recipes");
  return body.find((recipe: { id: number }) => recipe.id === id);
}

test("a recept a hozzávalókkal együtt, sorrendben mentődik", async () => {
  const { id } = await create({
    name: "  Palacsinta ",
    description: "Süsd ki",
    ingredients: [
      { name: " Liszt ", quantity: 200, unit: "g" },
      { name: "", quantity: null, unit: null },
      { name: "Alma", quantity: 1.5, unit: "db" },
      { name: "só" },
    ],
  });

  const recipe = await getRecipe(id);
  assert.equal(recipe.name, "Palacsinta");
  assert.equal(recipe.description, "Süsd ki");
  assert.deepEqual(
    recipe.ingredients.map((ing: Record<string, unknown>) => [
      ing.name,
      ing.quantity,
      ing.unit,
    ]),
    [
      ["liszt", 200, "g"],
      ["alma", 1.5, "db"],
      ["só", null, null],
    ],
  );
});

test("a receptek magyar ábécérendben jönnek", async () => {
  for (const name of ["Zöldborsó", "Ecetes uborka", "Édes krumpli", "Alma"]) {
    await create({ name });
  }
  const { body } = await app.request("GET", "/api/recipes");
  assert.deepEqual(
    body.map((recipe: { name: string }) => recipe.name),
    ["Alma", "Ecetes uborka", "Édes krumpli", "Zöldborsó"],
  );
});

test("egyszerre mentett receptek közös hozzávalója nem okoz hibát", async () => {
  const name = `közös ${Date.now()}`;
  await Promise.all(
    Array.from({ length: 8 }, (_, index) =>
      create({ name: `Recept ${index}`, ingredients: [{ name }] }),
    ),
  );
  const { body } = await app.request("GET", "/api/ingredients");
  assert.equal(
    body.filter((item: { name: string }) => item.name === name).length,
    1,
  );
});

test("hibás adatokra 400-at ad, és nem marad ott a feltöltött kép", async () => {
  const wrong: [Parameters<typeof recipeForm>[0], RegExp][] = [
    [{}, /neve kötelező/],
    [{ name: "   " }, /neve kötelező/],
    [{ name: "x".repeat(201) }, /200 karakter/],
    [{ name: "A", ingredients: "{nem json" }, /hozzávalólista/],
    [{ name: "A", ingredients: '{"name":"só"}' }, /hozzávalólista/],
    [{ name: "A", ingredients: "[null]" }, /hozzávaló/],
    [{ name: "A", ingredients: [{ name: "só", quantity: -1 }] }, /negatív/],
    [{ name: "A", ingredients: [{ name: "só", quantity: 1e9 }] }, /nagy/],
    [{ name: "A", sourceUrl: "javascript:alert(1)" }, /Hibás link/],
    [{ name: "A", sourceUrl: "nem link" }, /Hibás link/],
  ];
  for (const [fields, message] of wrong) {
    const response = await app.request(
      "POST",
      "/api/recipes",
      recipeForm(fields, PNG),
    );
    assert.equal(response.status, 400, JSON.stringify(fields));
    assert.match(response.body.error, message);
  }
  await waitForFiles(0);
});

test("csak kép tölthető fel, legfeljebb 5 MB", async () => {
  const wrongType = await app.request(
    "POST",
    "/api/recipes",
    recipeForm({ name: "A" }, { type: "text/html", bytes: 10 }),
  );
  assert.equal(wrongType.status, 400);
  assert.match(wrongType.body.error, /tölthető fel/);

  const tooBig = await app.request(
    "POST",
    "/api/recipes",
    recipeForm({ name: "A" }, { type: "image/png", bytes: 6 * 1024 * 1024 }),
  );
  assert.equal(tooBig.status, 400);
  assert.match(tooBig.body.error, /5 MB/);
  await waitForFiles(0);
});

async function waitForFiles(count: number) {
  for (let i = 0; i < 50 && app.uploadedFiles().length !== count; i++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.equal(app.uploadedFiles().length, count);
}

test("a kép megmarad, cserélhető és törölhető", async () => {
  const { id, image_path: first } = await create({ name: "Képes" }, PNG);
  assert.equal((await app.request("GET", first)).status, 200);

  await app.request(
    "PUT",
    `/api/recipes/${id}`,
    recipeForm({ name: "Új név" }),
  );
  assert.equal((await getRecipe(id)).image_path, first);

  await app.request(
    "PUT",
    `/api/recipes/${id}`,
    recipeForm({ name: "Új név" }, PNG),
  );
  const second = (await getRecipe(id)).image_path;
  assert.notEqual(second, first);
  await waitForFiles(1);
  assert.equal((await app.request("GET", first)).status, 404);

  await app.request(
    "PUT",
    `/api/recipes/${id}`,
    recipeForm({ name: "Új név", removeImage: true }),
  );
  assert.equal((await getRecipe(id)).image_path, null);
  await waitForFiles(0);
});

test("nem létező vagy hibás azonosító", async () => {
  const missing = await app.request(
    "PUT",
    "/api/recipes/999999",
    recipeForm({ name: "A" }, PNG),
  );
  assert.equal(missing.status, 404);
  await waitForFiles(0);
  assert.equal(
    (await app.request("DELETE", "/api/recipes/999999")).status,
    404,
  );
  assert.equal((await app.request("DELETE", "/api/recipes/abc")).status, 400);
  assert.equal(
    (await app.request("DELETE", "/api/recipes/99999999999")).status,
    400,
  );
});

test("a link előnézete nem vész el, ha a linkelt oldal nem elérhető", async () => {
  let online = true;
  const site = http.createServer((_req, res) => {
    res.statusCode = online ? 200 : 503;
    res.end(
      online
        ? '<title>x</title><meta property="og:title" content="Gulyás &amp; társai">'
        : "<title>503 Hiba</title>",
    );
  });
  await new Promise<void>((resolve) => site.listen(0, "127.0.0.1", resolve));
  const sourceUrl = `http://127.0.0.1:${(site.address() as AddressInfo).port}/`;

  try {
    const { id } = await create({ name: "Gulyás", sourceUrl });
    assert.equal((await getRecipe(id)).preview_title, "Gulyás & társai");

    online = false;
    const form = () => recipeForm({ name: "Gulyásleves", sourceUrl });
    await app.request("PUT", `/api/recipes/${id}`, form());
    assert.equal((await getRecipe(id)).preview_title, "Gulyás & társai");

    const other = await create({ name: "Másik", sourceUrl });
    assert.equal((await getRecipe(other.id)).preview_title, null);

    await app.request(
      "PUT",
      `/api/recipes/${id}`,
      recipeForm({ name: "Link nélkül" }),
    );
    assert.equal((await getRecipe(id)).preview_title, null);
  } finally {
    site.closeAllConnections();
    site.close();
  }
});

test("ismeretlen végpont és hibás JSON is JSON hibát ad", async () => {
  const unknown = await app.request("GET", "/api/nincs-ilyen");
  assert.equal(unknown.status, 404);
  assert.ok(unknown.body.error);

  const response = await fetch(`${app.url}/api/units`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{hibas",
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "Hibás kérés" });
});

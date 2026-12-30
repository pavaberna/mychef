import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";
import sharp from "sharp";
import { PNG, recipeForm, startTestApp, type TestApp } from "./helpers";

const QUOTA = 500 * 1024 * 1024;

let app: TestApp;

before(async () => {
  app = await startTestApp();
});
after(() => app.stop());
beforeEach(async () => {
  await app.pool.query("DELETE FROM recipes");
  for (const file of app.uploadedFiles()) {
    fs.rmSync(path.join(app.uploadsDir, file));
  }
});

const post = (data: Uint8Array, type = "image/jpeg", name = "Képes") =>
  app.request(
    "POST",
    "/api/recipes",
    recipeForm({ name }, { type, data: Uint8Array.from(data) }),
  );

async function waitForFiles(count: number) {
  for (let i = 0; i < 50 && app.uploadedFiles().length !== count; i++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.equal(app.uploadedFiles().length, count);
}

const photo = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#a43" } });

test("a fotó kicsinyítve, elforgatva, rejtett adatok nélkül mentődik", async () => {
  const jpeg = await photo(4032, 3024)
    .jpeg()
    // Telefonos fotó: fektetve készült, és benne van a készítés helye.
    .withExif({
      IFD0: { Make: "Apple" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "47/1 29/1 0/1" },
    })
    .withMetadata({ orientation: 6 })
    .toBuffer();
  assert.ok((await sharp(jpeg).metadata()).exif);

  const { status, body } = await post(jpeg);
  assert.equal(status, 201);
  assert.match(body.image_path, /^\/uploads\/[\w-]+\.webp$/);
  const file = path.join(app.uploadsDir, path.basename(body.image_path));
  const saved = await sharp(fs.readFileSync(file)).metadata();
  assert.equal(saved.format, "webp");
  assert.deepEqual([saved.width, saved.height], [1200, 1600]);
  assert.equal(saved.exif, undefined);

  const { rows } = await app.pool.query("SELECT image_bytes FROM recipes");
  assert.equal(rows[0].image_bytes, fs.statSync(file).size);
  const response = await fetch(app.url + body.image_path);
  assert.equal(response.status, 401);
});

test("minden engedélyezett formátum működik, a kis kép nem nő meg", async () => {
  const source = photo(300, 200);
  for (const [type, data] of [
    ["image/jpeg", await source.clone().jpeg().toBuffer()],
    ["image/png", await source.clone().png().toBuffer()],
    ["image/webp", await source.clone().webp().toBuffer()],
    ["image/avif", await source.clone().avif().toBuffer()],
    ["image/gif", await source.clone().gif().toBuffer()],
  ] as const) {
    const { status, body } = await post(data, type);
    assert.equal(status, 201, type);
    const file = path.join(app.uploadsDir, path.basename(body.image_path));
    const saved = await sharp(fs.readFileSync(file)).metadata();
    assert.deepEqual([saved.format, saved.width], ["webp", 300], type);
  }
});

test("hamis, sérült és túl nagy képet nem fogad el", async () => {
  const jpeg = await photo(800, 600).jpeg().toBuffer();
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>';
  const huge = await photo(13000, 10000).png().toBuffer();
  const attempts: [string, Uint8Array, string, RegExp][] = [
    ["HTML", Buffer.from("<script>1</script>"), "text/html", /tölthető fel/],
    [
      "HTML képnek",
      Buffer.from("<script>1</script>"),
      "image/png",
      /olvasható/,
    ],
    ["SVG képnek", Buffer.from(svg), "image/png", /olvasható/],
    ["SVG", Buffer.from(svg), "image/svg+xml", /tölthető fel/],
    ["csonka", jpeg.subarray(0, jpeg.length / 2), "image/jpeg", /olvasható/],
    ["üres", Buffer.alloc(0), "image/jpeg", /olvasható/],
    ["130 megapixel", huge, "image/png", /felbontású/],
    ["26 MB", Buffer.alloc(26 * 1024 * 1024), "image/jpeg", /25 MB/],
  ];
  for (const [name, data, type, message] of attempts) {
    const { status, body } = await post(data, type);
    assert.equal(status, 400, name);
    assert.match(body.error, message, name);
  }
  assert.equal(app.uploadedFiles().length, 0);
  const { rows } = await app.pool.query("SELECT 1 FROM recipes");
  assert.equal(rows.length, 0);
});

test("a tárhelykorlát egyszerre érkező képekkel sem léphető túl", async () => {
  const { body: first } = await post(PNG.data, PNG.type);
  const { rows } = await app.pool.query("SELECT image_bytes FROM recipes");
  const size = rows[0].image_bytes as number;
  const fill = (free: number) =>
    app.pool.query("UPDATE recipes SET image_bytes = $2 WHERE id = $1", [
      first.id,
      QUOTA - free,
    ]);

  // Már csak két képnyi hely van.
  await fill(2 * size);
  const results = await Promise.all(
    Array.from({ length: 5 }, () => post(PNG.data, PNG.type)),
  );
  assert.deepEqual(
    results.map((result) => result.status).sort(),
    [201, 201, 413, 413, 413],
  );
  await waitForFiles(3);

  const saved = results.find((result) => result.status === 201)!;
  const route = `/api/recipes/${saved.body.id}`;
  // Kép nélkül menthető, és a meglévő kép cserélhető.
  assert.equal(
    (await app.request("POST", "/api/recipes", recipeForm({ name: "A" })))
      .status,
    201,
  );
  assert.equal(
    (await app.request("PUT", route, recipeForm({ name: "B" }, PNG))).status,
    204,
  );
  await waitForFiles(3);

  await fill(0);
  const full = await app.request("PUT", route, recipeForm({ name: "C" }, PNG));
  assert.equal(full.status, 413);
  assert.match(full.body.error, /tárhelye/);
  await waitForFiles(3);

  // Más háztartás tárhelyét nem érinti.
  await app.pool.query("INSERT INTO households (name) VALUES ('Másik')");
  const other = await app.requestAs(
    2,
    "POST",
    "/api/recipes",
    recipeForm({ name: "D" }, PNG),
  );
  assert.equal(other.status, 201);
  const { body } = await app.request("GET", "/api/household");
  assert.equal(body.imageQuota, QUOTA);
  assert.ok(body.imagesUsed >= QUOTA);

  // Törléssel felszabadul a hely.
  await app.request("DELETE", `/api/recipes/${first.id}`);
  assert.equal((await post(PNG.data, PNG.type)).status, 201);
});

test("a régi képek átalakulnak, a sérült és hiányzó marad", async () => {
  const { convertOldImages } =
    require("../src/convertImages") as typeof import("../src/convertImages");
  const write = (name: string, data: Uint8Array) =>
    fs.writeFileSync(path.join(app.uploadsDir, name), data);
  write("regi.jfif", await photo(2000, 1000).jpeg().toBuffer());
  write("serult.jpg", Buffer.from("nem kép"));
  await app.pool.query(
    `INSERT INTO recipes (household_id, name, image_path) VALUES
       (1, 'a', '/uploads/regi.jfif'), (1, 'b', '/uploads/serult.jpg'),
       (1, 'c', '/uploads/hianyzik.jpg'), (1, 'd', NULL)`,
  );
  await convertOldImages();
  await waitForFiles(2);
  const read = async () =>
    (await app.pool.query("SELECT image_path FROM recipes ORDER BY name")).rows;
  const paths = (await read()).map((row) => row.image_path);
  assert.match(paths[0], /\.webp$/);
  assert.deepEqual(paths.slice(1), [
    "/uploads/serult.jpg",
    "/uploads/hianyzik.jpg",
    null,
  ]);
  assert.equal((await app.request("GET", paths[0])).status, 200);

  await convertOldImages();
  assert.equal((await read())[0].image_path, paths[0]);
});

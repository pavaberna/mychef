import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, test, type TestContext } from "node:test";
import zlib from "node:zlib";
import { fetchPreview } from "../src/linkPreview";
import { fetchPage, isPublicAddress, network } from "../src/safeFetch";
import { recipeForm, startTestApp, type TestApp } from "./helpers";

// Egy helyi szerver játssza a külső weboldalt.
let site: http.Server;
let port: number;
let hits: http.IncomingMessage[] = [];
let respond: http.RequestListener;

before(async () => {
  site = http.createServer((req, res) => {
    hits.push(req);
    respond(req, res);
  });
  await new Promise<void>((resolve) => site.listen(0, "::", resolve));
  port = (site.address() as AddressInfo).port;
});
after(() => {
  site.closeAllConnections();
  site.close();
});
beforeEach(() => {
  hits = [];
  respond = (_req, res) => {
    res.setHeader("Content-Type", "text/html");
    res.end("<title>Titkos belső oldal</title>");
  };
});

const page = (html: string | Buffer, headers: Record<string, string> = {}) => {
  respond = (_req, res) => {
    res.writeHead(200, { "Content-Type": "text/html", ...headers });
    res.end(html);
  };
};

// Úgy tesz, mintha a helyi szerver a nyilvános interneten lenne.
function allowLocal(t: TestContext) {
  t.mock.method(network, "isAllowedPort", () => true);
  t.mock.method(
    network,
    "isPublicAddress",
    (address: string) => address === "127.0.0.1",
  );
}

test("csak a nyilvános címek számítanak elérhetőnek", () => {
  for (const address of [
    "127.0.0.1",
    "127.8.8.8",
    "0.0.0.0",
    "10.0.0.1",
    "172.17.0.2",
    "192.168.1.30",
    "169.254.169.254",
    "100.64.0.1",
    "224.0.0.1",
    "255.255.255.255",
    "::",
    "::1",
    "::ffff:192.168.1.1",
    "::ffff:7f00:1",
    "::192.168.1.1",
    "64:ff9b::c0a8:101",
    "2002:c0a8:101::1",
    "fe80::1",
    "fec0::1",
    "fd00::1",
    "ff02::1",
    "nem cím",
    "",
  ]) {
    assert.equal(isPublicAddress(address), false, address);
  }
  for (const address of ["8.8.8.8", "::ffff:8.8.8.8", "2a00:1450:400d::200e"]) {
    assert.equal(isPublicAddress(address), true, address);
  }
});

test("belső cím semmilyen alakban nem érhető el", async (t) => {
  // A portot engedjük, hogy biztosan a cím miatt utasítsa el.
  t.mock.method(network, "isAllowedPort", () => true);
  for (const host of [
    "127.0.0.1",
    "localhost",
    "LOCALHOST.",
    "0.0.0.0",
    "0",
    "127.1",
    "2130706433",
    "0x7f000001",
    "0177.0.0.1",
    "[::1]",
    "[::ffff:127.0.0.1]",
    "felhasznalo:jelszo@127.0.0.1",
  ]) {
    assert.equal(await fetchPage(`http://${host}:${port}/`), null, host);
  }
  for (const url of ["file:///etc/passwd", "ftp://pelda.hu/", "nem link"]) {
    assert.equal(await fetchPage(url), null, url);
  }
  assert.equal(hits.length, 0);
});

test("belső címre mutató név és szokatlan port is tiltott", async (t) => {
  const lookup = t.mock.method(network, "lookup", async () => [
    { address: "192.168.1.1", family: 4 },
  ]);
  assert.equal(await fetchPage("http://router.pelda.hu/"), null);
  // Elég, ha a több cím közül az egyik belső.
  lookup.mock.mockImplementation(async () => [
    { address: "93.184.216.34", family: 4 },
    { address: "10.0.0.5", family: 4 },
  ]);
  assert.equal(await fetchPage("https://vegyes.pelda.hu/"), null);
  assert.equal(lookup.mock.callCount(), 2);

  t.mock.method(network, "isPublicAddress", () => true);
  lookup.mock.mockImplementation(async () => [
    { address: "127.0.0.1", family: 4 },
  ]);
  assert.equal(await fetchPage(`http://pelda.hu:${port}/`), null);
  assert.equal(hits.length, 0);
});

test("pontosan az ellenőrzött címre csatlakozik", async (t) => {
  allowLocal(t);
  // Másodszorra már belső címet adna: ha újra lekérdezné, az kiderülne.
  let calls = 0;
  t.mock.method(network, "lookup", async () => [
    { address: calls++ === 0 ? "127.0.0.1" : "192.168.1.1", family: 4 },
  ]);
  page("<title>Külső oldal</title>");
  const result = await fetchPage(`http://pelda.hu:${port}/a?b=1`);
  assert.match(result?.html ?? "", /Külső oldal/);
  assert.equal(calls, 1);
  assert.equal(hits[0].headers.host, `pelda.hu:${port}`);
  assert.equal(hits[0].url, "/a?b=1");
});

test("az átirányítás célját is ellenőrzi", async (t) => {
  allowLocal(t);
  const redirect = (location: string) => {
    respond = (_req, res) => {
      res.writeHead(302, { Location: location });
      res.end();
    };
  };
  for (const target of [
    "http://192.168.1.1/",
    `http://[::1]:${port}/`,
    "file:///etc/passwd",
  ]) {
    hits = [];
    redirect(target);
    assert.equal(await fetchPage(`http://127.0.0.1:${port}/`), null, target);
    assert.equal(hits.length, 1, target);
  }

  // Végtelen körbe-átirányítás
  hits = [];
  redirect("/");
  assert.equal(await fetchPage(`http://127.0.0.1:${port}/`), null);
  assert.equal(hits.length, 6);

  respond = (req, res) => {
    if (req.url === "/") {
      res.writeHead(301, { Location: "/uj/hely" });
      res.end();
      return;
    }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(
      '<title>Megvan</title><meta property="og:image" content="kep.jpg">',
    );
  };
  assert.deepEqual(await fetchPreview(`http://127.0.0.1:${port}/`), {
    title: "Megvan",
    image: `http://127.0.0.1:${port}/uj/kep.jpg`,
  });
});

test("óriási, tömörített és lassú válasz sem akasztja meg", async (t) => {
  allowLocal(t);
  const url = `http://127.0.0.1:${port}/`;

  // Soha véget nem érő oldal
  respond = (_req, res) => {
    res.writeHead(200, { "Content-Type": "text/html" });
    const write = () => {
      while (!res.destroyed && res.write("x".repeat(65536)));
    };
    res.on("drain", write);
    res.write("<title>Végtelen</title>");
    write();
  };
  const endless = await fetchPage(url);
  const length = endless?.html.length ?? 0;
  assert.ok(length > 1_000_000 && length <= 1024 * 1024, String(length));

  // 100 MB, néhány kilobájtba csomagolva
  const bomb = zlib.brotliCompressSync(Buffer.alloc(100 * 1024 * 1024), {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 1 },
  });
  page(bomb, { "Content-Encoding": "br" });
  assert.equal((await fetchPage(url))?.html.length, 1024 * 1024);

  page(zlib.gzipSync("<title>Tömörített</title>"), {
    "Content-Encoding": "gzip",
  });
  assert.equal((await fetchPreview(url)).title, "Tömörített");
  page("nem tömörített", { "Content-Encoding": "gzip" });
  assert.equal(await fetchPage(url), null);

  // Szándékosan elrontott oldal
  page("<meta ".repeat(170_000) + "<title".repeat(1000));
  const started = Date.now();
  assert.equal((await fetchPreview(url)).title, null);
  assert.ok(Date.now() - started < 1000, `${Date.now() - started} ms`);

  const timeout = AbortSignal.timeout.bind(AbortSignal);
  t.mock.method(AbortSignal, "timeout", () => timeout(150));
  respond = (_req, res) => {
    res.writeHead(200, { "Content-Type": "text/html" });
    res.write("<title>Lassú</title>");
  };
  assert.equal(await fetchPage(url), null);
  respond = () => {};
  assert.equal(await fetchPage(url), null);
  t.mock.method(network, "lookup", () => new Promise<never>(() => {}));
  assert.equal(await fetchPage(url), null);
});

test("tartalom: kódolás, típus és káros képcím", async (t) => {
  allowLocal(t);
  const url = `http://127.0.0.1:${port}/`;
  const latin2 = Buffer.from("<title>H\xfasleves f\xf5zve</title>", "latin1");
  page(latin2, { "Content-Type": "text/html; charset=iso-8859-2" });
  assert.equal((await fetchPreview(url)).title, "Húsleves főzve");
  page(Buffer.concat([Buffer.from('<meta charset="windows-1250">'), latin2]));
  assert.equal((await fetchPreview(url)).title, "Húsleves főzve");

  page("{}", { "Content-Type": "application/json" });
  assert.equal(await fetchPage(url), null);

  for (const image of ["javascript:alert(1)", "data:image/png;base64,AA"]) {
    page(`<title>x</title><meta property="og:image" content="${image}">`);
    assert.equal((await fetchPreview(url)).image, null, image);
  }
  page(`<title>${"x".repeat(1000)}</title>`);
  assert.equal((await fetchPreview(url)).title?.length, 300);
});

test("a link előnézete nem vész el, ha a linkelt oldal nem elérhető", async (t) => {
  allowLocal(t);
  const app: TestApp = await startTestApp();
  const sourceUrl = `http://127.0.0.1:${port}/`;
  const save = (method: string, route: string, fields: object) =>
    app.request(method, route, recipeForm(fields));
  const titleOf = async (id: number) =>
    (await app.request("GET", "/api/recipes")).body.find(
      (recipe: { id: number }) => recipe.id === id,
    ).preview_title;

  try {
    page(
      '<title>x</title><meta property="og:title" content="Gulyás &amp; társai">',
      { "Content-Type": "text/html; charset=utf-8" },
    );
    const { body } = await save("POST", "/api/recipes", {
      name: "Gulyás",
      sourceUrl,
    });
    assert.equal(await titleOf(body.id), "Gulyás & társai");

    respond = (_req, res) => {
      res.writeHead(503, { "Content-Type": "text/html" });
      res.end("<title>503 Hiba</title>");
    };
    const route = `/api/recipes/${body.id}`;
    await save("PUT", route, { name: "Gulyásleves", sourceUrl });
    assert.equal(await titleOf(body.id), "Gulyás & társai");

    const other = await save("POST", "/api/recipes", {
      name: "Másik",
      sourceUrl,
    });
    assert.equal(other.status, 201);
    assert.equal(await titleOf(other.body.id), null);

    await save("PUT", route, { name: "Link nélkül" });
    assert.equal(await titleOf(body.id), null);
  } finally {
    await app.stop();
  }
});

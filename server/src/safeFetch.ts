import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { pipeline, type Readable } from "node:stream";
import zlib from "node:zlib";
import ipaddr from "ipaddr.js";

const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 5;
// Az előnézethez az oldal eleje kell, ennél többet nem olvasunk be.
const MAX_BYTES = 1024 * 1024;

// Csak a nyilvános internet címei. Minden más (otthoni hálózat, router, a
// szerver maga, a Docker konténerei) tiltott.
export function isPublicAddress(address: string) {
  try {
    const ip = ipaddr.process(address);
    if (ip.range() !== "unicast") return false;
    // IPv6-ból csak a kiosztott nyilvános tartomány (2000::/3).
    return ip.kind() === "ipv4" || (ip.toByteArray()[0] & 0xe0) === 0x20;
  } catch {
    return false;
  }
}

// Külön objektum, hogy a tesztek helyi szervert is használhassanak.
export const network = {
  lookup: (host: string) => dns.lookup(host, { all: true }),
  isPublicAddress,
  // Alapértelmezett port (80 vagy 443) esetén a port üres.
  isAllowedPort: (port: string) => port === "",
};

// Letölt egy HTML-oldalt egy felhasználó által megadott címről. Bármi gond van
// (tiltott cím, hiba, nem HTML), null. Az átirányításokat egyenként ellenőrzi.
export async function fetchPage(address: string) {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    let url = new URL(address);
    for (let i = 0; i <= MAX_REDIRECTS; i++) {
      const response = await open(url, signal);
      const { statusCode = 0, headers } = response;
      if (statusCode >= 300 && statusCode < 400 && headers.location) {
        response.destroy();
        url = new URL(headers.location, url);
        continue;
      }
      const type = headers["content-type"] ?? "";
      if (
        statusCode < 200 ||
        statusCode >= 300 ||
        !/^\s*(text\/html|application\/xhtml\+xml)/i.test(type)
      ) {
        response.destroy();
        return null;
      }
      return { url: url.href, html: decode(await readBody(response), type) };
    }
    return null;
  } catch {
    return null;
  }
}

async function open(url: URL, signal: AbortSignal) {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Nem webcím");
  }
  if (!network.isAllowedPort(url.port)) throw new Error("Tiltott port");

  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = await withSignal(network.lookup(host), signal);
  if (
    addresses.length === 0 ||
    !addresses.every(({ address }) => network.isPublicAddress(address))
  ) {
    throw new Error("Tiltott cím");
  }
  // Pontosan arra a címre csatlakozunk, amelyiket ellenőriztük. Ha a kapcsolat
  // újra lekérdezné a nevet, közben átírhatnák egy belső címre.
  const target = addresses.find(({ family }) => family === 4) ?? addresses[0];

  return new Promise<http.IncomingMessage>((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    client
      .get(
        {
          host: target.address,
          servername: ipaddr.isValid(host) ? undefined : host,
          port: url.port || undefined,
          path: url.pathname + url.search,
          agent: false,
          signal,
          headers: {
            Host: url.host,
            "User-Agent": "Mozilla/5.0 (compatible; mychef)",
            Accept: "text/html,application/xhtml+xml",
            "Accept-Encoding": "gzip, br",
            "Accept-Language": "hu,en;q=0.5",
          },
        },
        resolve,
      )
      .on("error", reject);
  });
}

function withSignal<T>(promise: Promise<T>, signal: AbortSignal) {
  return Promise.race([
    promise,
    new Promise<never>((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      });
    }),
  ]);
}

// A korlát a kicsomagolt méretre vonatkozik, így egy apró, de hatalmasra
// kicsomagolódó válasz sem tudja megtölteni a memóriát.
async function readBody(response: http.IncomingMessage) {
  const encoding = response.headers["content-encoding"];
  const decoder =
    encoding === "gzip"
      ? zlib.createGunzip()
      : encoding === "br"
        ? zlib.createBrotliDecompress()
        : null;
  const stream: Readable = decoder
    ? pipeline(response, decoder, () => {})
    : response;

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of stream) {
    chunks.push(chunk);
    size += chunk.length;
    // A ciklus elhagyása a kapcsolatot is lezárja.
    if (size >= MAX_BYTES) break;
  }
  return Buffer.concat(chunks).subarray(0, MAX_BYTES);
}

// Régebbi magyar oldalak nem mindig UTF-8 kódolásúak.
function decode(body: Buffer, contentType: string) {
  const charset =
    contentType.match(/charset=["']?([\w-]+)/i)?.[1] ??
    body
      .subarray(0, 2048)
      .toString("latin1")
      .match(/<meta[^<>]{0,200}charset=["']?([\w-]+)/i)?.[1] ??
    "utf-8";
  try {
    return new TextDecoder(charset).decode(body);
  } catch {
    return new TextDecoder().decode(body);
  }
}

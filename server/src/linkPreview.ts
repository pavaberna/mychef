import { fetchPage } from "./safeFetch";

export type Preview = { title: string | null; image: string | null };

const EMPTY: Preview = { title: null, image: null };

function decodeHtml(text: string) {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}

// A [^<>] miatt egy szándékosan elrontott, hatalmas oldal feldolgozása is gyors.
function readMeta(html: string, property: string) {
  for (const tag of html.match(/<meta[^<>]+>/gi) ?? []) {
    const key = tag.match(/(?:property|name)=["']([^"']+)["']/i)?.[1];
    if (key?.toLowerCase() !== property) continue;
    const content = tag.match(/content=(["'])(.*?)\1/i)?.[2];
    if (content) return decodeHtml(content);
  }
  return null;
}

function toImageUrl(image: string | null, pageUrl: string) {
  if (!image || !URL.canParse(image, pageUrl)) return null;
  const url = new URL(image, pageUrl);
  const isWeb = url.protocol === "https:" || url.protocol === "http:";
  return isWeb && url.href.length <= 2000 ? url.href : null;
}

export async function fetchPreview(url: string | null): Promise<Preview> {
  if (!url) return EMPTY;
  const page = await fetchPage(url);
  if (!page) return EMPTY;
  const title =
    readMeta(page.html, "og:title") ??
    decodeHtml(page.html.match(/<title[^<>]*>([^<]*)<\/title>/i)?.[1] ?? "");
  return {
    title: title.slice(0, 300) || null,
    image: toImageUrl(readMeta(page.html, "og:image"), page.url),
  };
}

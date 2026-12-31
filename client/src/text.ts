export function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

export function parseQuantity(text: string) {
  return text === "" ? null : Number(text.replace(",", "."));
}

export function formatQuantity(quantity: number | null) {
  return quantity === null ? "" : String(quantity).replace(".", ",");
}

export function formatMegabytes(bytes: number) {
  const megabytes = bytes / 1024 / 1024;
  if (megabytes > 0 && megabytes < 1) return "1 MB alatt";
  return `${Math.round(megabytes)} MB`;
}

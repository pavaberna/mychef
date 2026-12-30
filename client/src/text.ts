// Kisbetűs, ékezet nélküli alak a kereséshez: "Pörkölt" -> "porkolt".
export function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

// A mennyiség mezőkben vessző és pont is használható tizedesjelnek.
export function parseQuantity(text: string) {
  return text === "" ? null : Number(text.replace(",", "."));
}

export function formatQuantity(quantity: number | null) {
  return quantity === null ? "" : String(quantity).replace(".", ",");
}

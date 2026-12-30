// Egységes alak: a Gmail a pontokat és a "+valami" részt figyelmen kívül hagyja,
// így a "Kis.Peti@gmail.com" és a "kispeti@gmail.com" ugyanaz a cím.
export function emailKey(email: string) {
  const [name, domain] = email.trim().toLowerCase().split("@");
  if (domain !== "gmail.com" && domain !== "googlemail.com") {
    return `${name}@${domain}`;
  }
  return `${name.split("+")[0].replaceAll(".", "")}@gmail.com`;
}

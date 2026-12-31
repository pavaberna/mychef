export function emailKey(email: string) {
  const [name, domain] = email.trim().toLowerCase().split("@");
  if (domain !== "gmail.com" && domain !== "googlemail.com") {
    return `${name}@${domain}`;
  }
  return `${name.split("+")[0].replaceAll(".", "")}@gmail.com`;
}

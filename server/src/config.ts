// A kötelező beállítások az .env fájlból. Ha valamelyik hiányzik, a szerver
// inkább el sem indul, mint hogy rosszul védve fusson.
export function readConfig() {
  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
  if (!googleClientId.endsWith(".apps.googleusercontent.com")) {
    throw new Error("Hiányzó vagy hibás GOOGLE_CLIENT_ID az .env fájlban");
  }
  const adminEmail = process.env.ADMIN_EMAIL?.trim() ?? "";
  if (!/^[^@\s]+@[^@\s]+$/.test(adminEmail)) {
    throw new Error("Hiányzó vagy hibás ADMIN_EMAIL az .env fájlban");
  }
  return { googleClientId, adminEmail };
}

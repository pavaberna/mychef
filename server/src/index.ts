import { createApp } from "./app";
import { readConfig } from "./config";
import { port } from "./db";
import { createGoogleVerifier } from "./google";
import { migrate } from "./migrate";
import { ensureAdmin } from "./users";

async function start() {
  const { googleClientId, adminEmail } = readConfig();
  await migrate();
  await ensureAdmin(adminEmail);

  const app = createApp({
    googleClientId,
    verifyCredential: createGoogleVerifier(googleClientId),
  });
  app.listen(port, "0.0.0.0", () => {
    console.log(`Szerver fut: http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error("A szerver nem tudott elindulni:", error);
  process.exit(1);
});

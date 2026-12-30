import { createApp } from "./app";
import { port } from "./db";
import { migrate } from "./migrate";

// Amíg nincs belépés, mindenki az első háztartást látja.
const app = createApp(() => 1);

async function start() {
  await migrate();
  app.listen(port, "0.0.0.0", () => {
    console.log(`Szerver fut: http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error("A szerver nem tudott elindulni:", error);
  process.exit(1);
});

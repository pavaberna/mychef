import { app } from "./app";
import { port } from "./db";
import { migrate } from "./migrate";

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

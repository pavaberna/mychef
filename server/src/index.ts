import { app } from "./app";
import { port } from "./db";

app.listen(port, "0.0.0.0", () => {
  console.log(`Szerver fut: http://localhost:${port}`);
});

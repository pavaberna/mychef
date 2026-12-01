import fs from "node:fs";
import path from "node:path";
import express from "express";
import { config } from "./config";
import { pool } from "./db";
import { recipesRouter } from "./recipes";

const app = express();
app.use(express.json());

app.get("/api/health", async (_req, res) => {
  try {
    const result = await pool.query("SELECT now() AS time");
    res.json({ status: "ok", db: "connected", time: result.rows[0].time });
  } catch {
    res.status(500).json({ status: "error", db: "unreachable" });
  }
});

app.use("/api/recipes", recipesRouter);

const clientDir = path.resolve("../client/dist");
if (fs.existsSync(clientDir)) {
  app.use(express.static(clientDir));
  app.use((_req, res) => {
    res.sendFile(path.join(clientDir, "index.html"));
  });
}

app.listen(config.port, "0.0.0.0", () => {
  console.log(`Szerver fut: http://localhost:${config.port}`);
});

import express from "express";
import { config } from "./config";
import { pool } from "./db";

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

app.listen(config.port, "0.0.0.0", () => {
  console.log(`Szerver fut: http://localhost:${config.port}`);
});

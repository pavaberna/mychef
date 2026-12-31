import type { RequestHandler } from "express";
import { authDb, type Db } from "./db";

export async function getVersion(db: Db) {
  const result = await db.query("SELECT id, version FROM households");
  const { id, version } = result.rows[0];
  return `${id}-${version}`;
}

export const countChanges: RequestHandler = (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.on("finish", () => {
      if (res.statusCode >= 400) return;
      authDb
        .query("UPDATE households SET version = version + 1 WHERE id = $1", [
          res.locals.user.householdId,
        ])
        .catch((error: Error) => {
          console.error("A módosítás jelzése nem sikerült:", error.message);
        });
    });
  }
  next();
};

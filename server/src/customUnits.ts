import type { Db } from "./db";
import { HttpError } from "./errors";

export async function getCustomUnits(db: Db) {
  const result = await db.query("SELECT name FROM custom_units ORDER BY name");
  return result.rows.map((row) => row.name as string);
}

export async function addCustomUnit(db: Db, name: string) {
  await db.query(
    "INSERT INTO custom_units (name) VALUES ($1) ON CONFLICT DO NOTHING",
    [name],
  );
}

export async function deleteCustomUnit(db: Db, name: string) {
  const recipes = await db.query(
    `SELECT DISTINCT r.name
     FROM recipe_ingredients ri
     JOIN recipes r ON r.id = ri.recipe_id
     WHERE ri.unit = $1
     ORDER BY r.name`,
    [name],
  );
  if (recipes.rows.length > 0) {
    const names = recipes.rows.map((row) => row.name).join(", ");
    throw new HttpError(
      409,
      `Nem törölhető, ezek a receptek használják: ${names}`,
    );
  }

  const onList = await db.query(
    "SELECT 1 FROM shopping_custom WHERE unit = $1 LIMIT 1",
    [name],
  );
  if (onList.rows.length > 0) {
    throw new HttpError(
      409,
      "Nem törölhető, a bevásárlólistán van ilyen egységű tétel",
    );
  }

  await db.query("DELETE FROM custom_units WHERE name = $1", [name]);
}

import { pool } from "./db";
import { HttpError } from "./errors";

export async function getCustomUnits() {
  const result = await pool.query("SELECT name FROM custom_units ORDER BY name");
  return result.rows.map((row) => row.name as string);
}

export async function addCustomUnit(name: string) {
  await pool.query(
    "INSERT INTO custom_units (name) VALUES ($1) ON CONFLICT DO NOTHING",
    [name],
  );
}

export async function deleteCustomUnit(name: string) {
  const recipes = await pool.query(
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

  const onList = await pool.query(
    "SELECT 1 FROM shopping_custom WHERE unit = $1 LIMIT 1",
    [name],
  );
  if (onList.rows.length > 0) {
    throw new HttpError(
      409,
      "Nem törölhető, a bevásárlólistán van ilyen egységű tétel",
    );
  }

  await pool.query("DELETE FROM custom_units WHERE name = $1", [name]);
}

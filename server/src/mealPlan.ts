import type { Db } from "./db";
import { HttpError } from "./errors";

export async function getMealPlan(db: Db) {
  const result = await db.query(
    "SELECT recipe_id, plan_date FROM meal_plan ORDER BY id",
  );
  return result.rows;
}

export async function addToMealPlan(db: Db, recipeId: number) {
  await db.transaction(async (client) => {
    const recipe = await client.query(
      "SELECT 1 FROM recipes WHERE id = $1 FOR KEY SHARE",
      [recipeId],
    );
    if (recipe.rows.length === 0)
      throw new HttpError(404, "Nincs ilyen recept");

    await client.query(
      "INSERT INTO meal_plan (recipe_id) VALUES ($1) ON CONFLICT DO NOTHING",
      [recipeId],
    );
    await client.query(
      `DELETE FROM shopping_removed
       WHERE ingredient_id IN (
         SELECT ingredient_id FROM recipe_ingredients WHERE recipe_id = $1
       )`,
      [recipeId],
    );
  });
}

export async function removeFromMealPlan(db: Db, recipeId: number) {
  await db.query("DELETE FROM meal_plan WHERE recipe_id = $1", [recipeId]);
}

export async function setMealPlanDate(
  db: Db,
  recipeId: number,
  planDate: string | null,
) {
  const result = await db.query(
    "UPDATE meal_plan SET plan_date = $1 WHERE recipe_id = $2",
    [planDate, recipeId],
  );
  if (result.rowCount === 0) {
    throw new HttpError(404, "Ez a recept már nincs a menüben");
  }
}

import { pool, withTransaction } from "./db";
import { HttpError } from "./errors";

export async function getMealPlan() {
  const result = await pool.query(
    "SELECT recipe_id, plan_date FROM meal_plan ORDER BY id",
  );
  return result.rows;
}

export async function addToMealPlan(recipeId: number) {
  await withTransaction(async (client) => {
    const recipe = await client.query(
      "SELECT 1 FROM recipes WHERE id = $1 FOR KEY SHARE",
      [recipeId],
    );
    if (recipe.rows.length === 0) throw new HttpError(404, "Nincs ilyen recept");

    await client.query(
      "INSERT INTO meal_plan (recipe_id) VALUES ($1) ON CONFLICT (recipe_id) DO NOTHING",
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

export async function removeFromMealPlan(recipeId: number) {
  await pool.query("DELETE FROM meal_plan WHERE recipe_id = $1", [recipeId]);
}

export async function setMealPlanDate(
  recipeId: number,
  planDate: string | null,
) {
  const result = await pool.query(
    "UPDATE meal_plan SET plan_date = $1 WHERE recipe_id = $2",
    [planDate, recipeId],
  );
  if (result.rowCount === 0) {
    throw new HttpError(404, "Ez a recept már nincs a menüben");
  }
}

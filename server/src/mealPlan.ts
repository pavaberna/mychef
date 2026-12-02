import { pool } from "./db";

export async function getMealPlan() {
  const result = await pool.query(
    "SELECT recipe_id, plan_date FROM meal_plan ORDER BY id",
  );
  return result.rows;
}

export async function addToMealPlan(recipeId: number) {
  await pool.query(
    "INSERT INTO meal_plan (recipe_id) VALUES ($1) ON CONFLICT (recipe_id) DO NOTHING",
    [recipeId],
  );
  await pool.query(
    `DELETE FROM shopping_removed
     WHERE ingredient_id IN (
       SELECT ingredient_id FROM recipe_ingredients WHERE recipe_id = $1
     )`,
    [recipeId],
  );
}

export async function removeFromMealPlan(recipeId: number) {
  await pool.query("DELETE FROM meal_plan WHERE recipe_id = $1", [recipeId]);
}

export async function setMealPlanDate(
  recipeId: number,
  planDate: string | null,
) {
  await pool.query("UPDATE meal_plan SET plan_date = $1 WHERE recipe_id = $2", [
    planDate,
    recipeId,
  ]);
}

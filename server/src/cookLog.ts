import type { Db } from "./db";
import { HttpError } from "./errors";
import { cleanUpAdjustments } from "./shoppingList";
import { todayString } from "./today";

// Ami egy elmúlt napra volt betervezve, az kikerül a menüből, és bekerül a
// naplóba. Egyetlen SQL-utasítás, így félúton nem veszhet el semmi.
export async function archivePastMeals(db: Db) {
  const result = await db.query(
    `WITH past AS (
       DELETE FROM meal_plan WHERE plan_date < $1 RETURNING recipe_id, plan_date
     ), logged AS (
       INSERT INTO cook_log (recipe_id, cooked_on)
       SELECT recipe_id, plan_date FROM past
       ON CONFLICT DO NOTHING
     )
     SELECT count(*)::int AS count FROM past`,
    [todayString()],
  );
  if (result.rows[0].count > 0) await cleanUpAdjustments(db);
}

export async function addCookedDate(db: Db, recipeId: number, date: string) {
  if (date > todayString()) {
    throw new HttpError(400, "Jövőbeli nap nem vehető fel");
  }
  // Ha nincs ilyen recept, az idegen kulcs hibájából 404-es válasz lesz.
  await db.query(
    "INSERT INTO cook_log (recipe_id, cooked_on) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    [recipeId, date],
  );
}

export async function removeCookedDate(db: Db, recipeId: number, date: string) {
  await db.query(
    "DELETE FROM cook_log WHERE recipe_id = $1 AND cooked_on = $2",
    [recipeId, date],
  );
}

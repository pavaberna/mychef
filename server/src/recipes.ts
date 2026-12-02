import { pool } from "./db";
import type { PoolClient } from "pg";

export type RecipeIngredientInput = {
  name: string;
  quantity: number | null;
  unit: string | null;
};

export async function getAllRecipes() {
  const recipes = await pool.query("SELECT * FROM recipes");
  const ingredients = await pool.query(`
    SELECT ri.recipe_id, i.id, i.name, i.category, ri.quantity, ri.unit
    FROM recipe_ingredients ri
    JOIN ingredients i ON i.id = ri.ingredient_id
    ORDER BY ri.position
  `);

  return recipes.rows
    .sort((a, b) => a.name.localeCompare(b.name, "hu"))
    .map((recipe) => ({
      ...recipe,
      ingredients: ingredients.rows.filter((ing) => ing.recipe_id === recipe.id),
    }));
}

async function saveIngredients(
  client: PoolClient,
  recipeId: number,
  ingredients: RecipeIngredientInput[],
) {
  for (const [index, ing] of ingredients.entries()) {
    const ingName = ing.name.trim().toLowerCase();
    if (!ingName) continue;

    let found = await client.query(
      "SELECT id FROM ingredients WHERE name = $1",
      [ingName],
    );

    if (found.rows.length === 0) {
      found = await client.query(
        "INSERT INTO ingredients (name) VALUES ($1) RETURNING id",
        [ingName],
      );
    }

    await client.query(
      "INSERT INTO recipe_ingredients (recipe_id, ingredient_id, quantity, unit, position) VALUES ($1, $2, $3, $4, $5)",
      [recipeId, found.rows[0].id, ing.quantity, ing.unit, index],
    );
  }
}

export async function createRecipe(
  name: string,
  description: string | null,
  ingredients: RecipeIngredientInput[],
  imagePath: string | null,
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const inserted = await client.query(
      "INSERT INTO recipes (name, description, image_path) VALUES ($1, $2, $3) RETURNING *",
      [name, description, imagePath],
    );
    const recipe = inserted.rows[0];

    await saveIngredients(client, recipe.id, ingredients);

    await client.query("COMMIT");
    return recipe;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function updateRecipe(
  id: number,
  name: string,
  description: string | null,
  ingredients: RecipeIngredientInput[],
  imagePath: string | null,
  removeImage: boolean,
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const old = await client.query(
      "SELECT image_path FROM recipes WHERE id = $1",
      [id],
    );
    if (old.rows.length === 0) {
      await client.query("ROLLBACK");
      return null;
    }

    await client.query(
      `UPDATE recipes
       SET name = $1, description = $2,
           image_path = CASE WHEN $5 THEN NULL ELSE COALESCE($3, image_path) END
       WHERE id = $4`,
      [name, description, imagePath, id, removeImage],
    );
    await client.query("DELETE FROM recipe_ingredients WHERE recipe_id = $1", [
      id,
    ]);
    await saveIngredients(client, id, ingredients);

    await client.query("COMMIT");
    return { oldImagePath: old.rows[0].image_path as string | null };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getAllIngredients() {
  const result = await pool.query(
    "SELECT id, name, category FROM ingredients ORDER BY name",
  );
  return result.rows;
}

export async function deleteRecipe(id: number) {
  const result = await pool.query(
    "DELETE FROM recipes WHERE id = $1 RETURNING image_path",
    [id],
  );
  return result.rows[0] ?? null;
}

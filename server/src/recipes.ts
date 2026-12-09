import { pool } from "./db";
import type { PoolClient } from "pg";

export type RecipeIngredientInput = {
  name: string;
  quantity: number | null;
  unit: string | null;
};

function decodeHtml(text: string) {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}

function readMeta(html: string, property: string) {
  for (const tag of html.match(/<meta[^>]+>/gi) ?? []) {
    const key = tag.match(/(?:property|name)=["']([^"']+)["']/i)?.[1];
    if (key?.toLowerCase() !== property) continue;
    const content = tag.match(/content=(["'])(.*?)\1/i)?.[2];
    if (content) return decodeHtml(content);
  }
  return null;
}

async function fetchPreview(url: string | null) {
  if (!url) return { title: null, image: null };
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(5000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; mychef)" },
    });
    const html = await response.text();
    const title =
      readMeta(html, "og:title") ??
      decodeHtml(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? "");
    const image = readMeta(html, "og:image");
    return {
      title: title || null,
      image: image ? new URL(image, url).href : null,
    };
  } catch {
    return { title: null, image: null };
  }
}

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
  sourceUrl: string | null,
) {
  const preview = await fetchPreview(sourceUrl);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const inserted = await client.query(
      `INSERT INTO recipes (name, description, image_path, source_url, preview_title, preview_image)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [name, description, imagePath, sourceUrl, preview.title, preview.image],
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
  sourceUrl: string | null,
) {
  const preview = await fetchPreview(sourceUrl);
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
           image_path = CASE WHEN $5 THEN NULL ELSE COALESCE($3, image_path) END,
           source_url = $6, preview_title = $7, preview_image = $8
       WHERE id = $4`,
      [
        name,
        description,
        imagePath,
        id,
        removeImage,
        sourceUrl,
        preview.title,
        preview.image,
      ],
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

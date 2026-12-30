import type { PoolClient } from "pg";
import type { Db } from "./db";
import { HttpError } from "./errors";
import type { RecipeIngredientInput, RecipeInput } from "./validation";

type Preview = { title: string | null; image: string | null };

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

async function fetchPreview(url: string | null): Promise<Preview> {
  if (!url) return { title: null, image: null };
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(5000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; mychef)" },
    });
    // Egy hibaoldal címe ("404 Not Found") ne kerüljön az előnézetbe.
    if (!response.ok) return { title: null, image: null };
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

export async function getAllRecipes(db: Db) {
  // cooked_dates: a főzések napjai, a legutóbbi elöl.
  const recipes = await db.query(`
    SELECT r.id, r.name, r.description, r.image_path, r.source_url,
      r.preview_title, r.preview_image, r.created_at, ARRAY(
      SELECT cooked_on::text FROM cook_log
      WHERE recipe_id = r.id
      ORDER BY cooked_on DESC
    ) AS cooked_dates
    FROM recipes r
  `);
  const ingredients = await db.query(`
    SELECT ri.recipe_id, i.id, i.name, i.category, ri.quantity, ri.unit
    FROM recipe_ingredients ri
    JOIN ingredients i ON i.id = ri.ingredient_id
    ORDER BY ri.position
  `);

  return recipes.rows
    .sort((a, b) => a.name.localeCompare(b.name, "hu"))
    .map((recipe) => ({
      ...recipe,
      ingredients: ingredients.rows.filter(
        (ing) => ing.recipe_id === recipe.id,
      ),
    }));
}

async function saveIngredients(
  client: PoolClient,
  recipeId: number,
  ingredients: RecipeIngredientInput[],
) {
  for (const [index, ing] of ingredients.entries()) {
    // Az ON CONFLICT ... DO UPDATE miatt a már létező hozzávaló id-ját is visszaadja.
    const saved = await client.query(
      `INSERT INTO ingredients (name) VALUES ($1)
       ON CONFLICT (household_id, name) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [ing.name],
    );

    await client.query(
      "INSERT INTO recipe_ingredients (recipe_id, ingredient_id, quantity, unit, position) VALUES ($1, $2, $3, $4, $5)",
      [recipeId, saved.rows[0].id, ing.quantity, ing.unit, index],
    );
  }
}

export async function createRecipe(
  db: Db,
  input: RecipeInput,
  imagePath: string | null,
) {
  const preview = await fetchPreview(input.sourceUrl);

  return db.transaction(async (client) => {
    const inserted = await client.query(
      `INSERT INTO recipes (name, description, image_path, source_url, preview_title, preview_image)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, image_path`,
      [
        input.name,
        input.description,
        imagePath,
        input.sourceUrl,
        preview.title,
        preview.image,
      ],
    );
    const recipe = inserted.rows[0];
    await saveIngredients(client, recipe.id, input.ingredients);
    return recipe;
  });
}

// Ha a link nem változott, a meglévő előnézet marad, és csak a hiányzó részt pótoljuk.
async function previewForUpdate(db: Db, id: number, url: string | null) {
  const result = await db.query(
    "SELECT source_url, preview_title, preview_image FROM recipes WHERE id = $1",
    [id],
  );
  const old = result.rows[0];
  if (!old) throw new HttpError(404, "Nincs ilyen recept");

  if (old.source_url !== url) return fetchPreview(url);

  const saved: Preview = { title: old.preview_title, image: old.preview_image };
  if (saved.title && saved.image) return saved;

  const fetched = await fetchPreview(url);
  return {
    title: saved.title ?? fetched.title,
    image: saved.image ?? fetched.image,
  };
}

export async function updateRecipe(
  db: Db,
  id: number,
  input: RecipeInput,
  imagePath: string | null,
) {
  const preview = await previewForUpdate(db, id, input.sourceUrl);

  return db.transaction(async (client) => {
    const old = await client.query(
      "SELECT image_path FROM recipes WHERE id = $1 FOR UPDATE",
      [id],
    );
    if (old.rows.length === 0) throw new HttpError(404, "Nincs ilyen recept");
    const oldImagePath = old.rows[0].image_path as string | null;

    await client.query(
      `UPDATE recipes
       SET name = $1, description = $2, image_path = $3,
           source_url = $4, preview_title = $5, preview_image = $6
       WHERE id = $7`,
      [
        input.name,
        input.description,
        imagePath ?? (input.removeImage ? null : oldImagePath),
        input.sourceUrl,
        preview.title,
        preview.image,
        id,
      ],
    );
    await client.query("DELETE FROM recipe_ingredients WHERE recipe_id = $1", [
      id,
    ]);
    await saveIngredients(client, id, input.ingredients);
    return { oldImagePath };
  });
}

export async function getAllIngredients(db: Db) {
  const result = await db.query(
    "SELECT id, name, category FROM ingredients ORDER BY name",
  );
  return result.rows;
}

export async function deleteRecipe(
  db: Db,
  id: number,
): Promise<{ image_path: string | null }> {
  const result = await db.query(
    "DELETE FROM recipes WHERE id = $1 RETURNING image_path",
    [id],
  );
  if (result.rows.length === 0) throw new HttpError(404, "Nincs ilyen recept");
  return result.rows[0];
}

// Csak a saját háztartás receptjéhez tartozó képet szolgáljuk ki.
export async function hasImage(db: Db, imagePath: string) {
  const result = await db.query(
    "SELECT 1 FROM recipes WHERE image_path = $1 LIMIT 1",
    [imagePath],
  );
  return result.rows.length > 0;
}

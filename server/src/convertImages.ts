import { authDb, householdDb } from "./db";
import { deleteImage, readImage, saveImage } from "./uploads";

export async function convertOldImages() {
  const households = await authDb.query("SELECT id FROM households");
  for (const { id } of households.rows) {
    const db = householdDb(id);
    const recipes = await db.query(
      `SELECT id, image_path FROM recipes
       WHERE image_path IS NOT NULL AND image_bytes = 0`,
    );
    for (const recipe of recipes.rows) {
      try {
        const image = await saveImage(await readImage(recipe.image_path));
        const updated = await db.query(
          `UPDATE recipes SET image_path = $1, image_bytes = $2
           WHERE id = $3 AND image_path = $4`,
          [image.path, image.bytes, recipe.id, recipe.image_path],
        );
        deleteImage(updated.rowCount ? recipe.image_path : image.path);
      } catch (error) {
        console.error(
          `A(z) ${recipe.image_path} kép átalakítása nem sikerült:`,
          (error as Error).message,
        );
      }
    }
  }
}

import { pool } from "./db";
import { sumIngredients } from "./units";

export async function getShoppingList() {
  const lines = await pool.query(
    `SELECT ri.ingredient_id, i.name, ri.quantity, ri.unit, so.position
      FROM meal_plan mp
      JOIN recipe_ingredients ri ON ri.recipe_id = mp.recipe_id
      JOIN ingredients i ON i.id = ri.ingredient_id
      LEFT JOIN shopping_order so ON so.ingredient_id = ri.ingredient_id
      WHERE ri.ingredient_id NOT IN (SELECT ingredient_id FROM shopping_removed)
      ORDER BY i.name`,
  );
  const custom = await pool.query(
    "SELECT id, name, position FROM shopping_custom ORDER BY id",
  );
  const removed = await pool.query(
    `SELECT count(DISTINCT sr.ingredient_id)::int AS count
     FROM shopping_removed sr
     JOIN recipe_ingredients ri ON ri.ingredient_id = sr.ingredient_id
     JOIN meal_plan mp ON mp.recipe_id = ri.recipe_id`,
  );

  const positions = new Map<number, number | null>(
    lines.rows.map((row) => [row.ingredient_id, row.position]),
  );

  const ingredientItems = sumIngredients(lines.rows).map((item) => ({
    type: "ingredient",
    id: item.ingredient_id,
    name: item.name,
    quantity: item.quantity,
    unit: item.unit,
    position: positions.get(item.ingredient_id) ?? null,
  }));

  const customItems = custom.rows.map((item) => ({
    type: "custom",
    id: item.id,
    name: item.name,
    quantity: null,
    unit: null,
    position: item.position,
  }));

  const items = [...ingredientItems, ...customItems].sort(
    (a, b) => (a.position ?? Infinity) - (b.position ?? Infinity),
  );

  return { items, removedCount: removed.rows[0].count };
}

export async function removeShoppingItem(ingredientId: number) {
  await pool.query(
    "INSERT INTO shopping_removed (ingredient_id) VALUES ($1) ON CONFLICT DO NOTHING",
    [ingredientId],
  );
}

export async function restoreShoppingItems() {
  await pool.query("DELETE FROM shopping_removed");
}

export async function addCustomItem(name: string) {
  const result = await pool.query(
    "INSERT INTO shopping_custom (name) VALUES ($1) RETURNING id, name",
    [name],
  );
  return result.rows[0];
}

export async function deleteCustomItem(id: number) {
  await pool.query("DELETE FROM shopping_custom WHERE id = $1", [id]);
}

export async function saveShoppingOrder(items: { type: string; id: number }[]) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM shopping_order");
    for (const [index, item] of items.entries()) {
      if (item.type === "ingredient") {
        await client.query(
          "INSERT INTO shopping_order (ingredient_id, position) VALUES ($1, $2) ON CONFLICT (ingredient_id) DO NOTHING",
          [item.id, index],
        );
      } else {
        await client.query(
          "UPDATE shopping_custom SET position = $1 WHERE id = $2",
          [index, item.id],
        );
      }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

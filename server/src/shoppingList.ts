import type { Db } from "./db";
import { HttpError } from "./errors";
import { sumIngredients, toBaseUnit, toDisplayUnit } from "./units";
import type { OrderItem } from "./validation";

const BASE_UNITS: Record<string, string> = { tömeg: "g", térfogat: "ml" };

const PLANNED_LINES = `SELECT ri.ingredient_id, i.name, ri.quantity, ri.unit, so.position
  FROM meal_plan mp
  JOIN recipe_ingredients ri ON ri.recipe_id = mp.recipe_id
  JOIN ingredients i ON i.id = ri.ingredient_id
  LEFT JOIN shopping_order so ON so.ingredient_id = ri.ingredient_id`;

const NOT_PLANNED = `ingredient_id NOT IN (
  SELECT ri.ingredient_id
  FROM meal_plan mp
  JOIN recipe_ingredients ri ON ri.recipe_id = mp.recipe_id
)`;

export async function getShoppingList(db: Db) {
  const lines = await db.query(
    `${PLANNED_LINES}
     WHERE ri.ingredient_id NOT IN (SELECT ingredient_id FROM shopping_removed)
     ORDER BY i.name`,
  );
  const custom = await db.query(
    "SELECT id, name, quantity, unit, position FROM shopping_custom ORDER BY id",
  );
  const adjustmentRows = await db.query(
    `SELECT sa.ingredient_id, sa.unit_group, sa.amount, i.name, so.position
     FROM shopping_adjustment sa
     JOIN ingredients i ON i.id = sa.ingredient_id
     LEFT JOIN shopping_order so ON so.ingredient_id = sa.ingredient_id
     WHERE sa.ingredient_id NOT IN (SELECT ingredient_id FROM shopping_removed)`,
  );
  const removed = await db.query(
    `SELECT count(DISTINCT sr.ingredient_id)::int AS count
     FROM shopping_removed sr
     JOIN recipe_ingredients ri ON ri.ingredient_id = sr.ingredient_id
     JOIN meal_plan mp ON mp.recipe_id = ri.recipe_id`,
  );

  const allLines = [...lines.rows];
  for (const row of adjustmentRows.rows) {
    allLines.push({
      ingredient_id: row.ingredient_id,
      name: row.name,
      quantity: 0,
      unit: BASE_UNITS[row.unit_group] ?? (row.unit_group || null),
      position: row.position,
    });
  }

  const positions = new Map<number, number | null>(
    allLines.map((row) => [row.ingredient_id, row.position]),
  );

  const adjustments = new Map<string, number>(
    adjustmentRows.rows.map((row) => [
      `${row.ingredient_id}-${row.unit_group}`,
      row.amount,
    ]),
  );

  const ingredientItems = sumIngredients(allLines, adjustments).map((item) => ({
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
    quantity: item.quantity,
    unit: item.unit,
    position: item.position,
  }));

  const items = [...ingredientItems, ...customItems].sort(
    (a, b) => (a.position ?? Infinity) - (b.position ?? Infinity),
  );

  return { items, removedCount: removed.rows[0].count };
}

export async function removeShoppingItem(db: Db, ingredientId: number) {
  await db.transaction(async (client) => {
    await client.query(
      "DELETE FROM shopping_adjustment WHERE ingredient_id = $1",
      [ingredientId],
    );
    await client.query(
      "INSERT INTO shopping_removed (ingredient_id) VALUES ($1) ON CONFLICT DO NOTHING",
      [ingredientId],
    );
  });
}

export async function restoreShoppingItems(db: Db) {
  await db.query("DELETE FROM shopping_removed");
}

async function addToExistingItem(
  db: Db,
  name: string,
  quantity: number,
  unit: string | null,
) {
  const added = toBaseUnit(quantity, unit);
  const { items } = await getShoppingList(db);
  const existing = items.find(
    (item) =>
      item.name.trim().toLowerCase() === name.trim().toLowerCase() &&
      item.quantity !== null &&
      toBaseUnit(item.quantity, item.unit).group === added.group,
  );
  if (!existing || existing.quantity === null) return false;

  if (existing.type === "ingredient") {
    await db.query(
      `INSERT INTO shopping_adjustment (ingredient_id, unit_group, amount, own_amount)
       VALUES ($1, $2, $3::numeric, $3::numeric)
       ON CONFLICT (household_id, ingredient_id, unit_group)
       DO UPDATE SET amount = shopping_adjustment.amount + EXCLUDED.amount,
                     own_amount = shopping_adjustment.own_amount + EXCLUDED.own_amount`,
      [existing.id, added.group, added.amount],
    );
  } else {
    const total =
      toBaseUnit(existing.quantity, existing.unit).amount + added.amount;
    const display = toDisplayUnit(added.group, total);
    await updateCustomItem(db, existing.id, display.quantity, display.unit);
  }
  return true;
}

export async function addCustomItem(
  db: Db,
  name: string,
  quantity: number | null,
  unit: string | null,
) {
  if (
    quantity !== null &&
    (await addToExistingItem(db, name, quantity, unit))
  ) {
    return { merged: true };
  }
  const result = await db.query(
    "INSERT INTO shopping_custom (name, quantity, unit) VALUES ($1, $2, $3) RETURNING id, name, quantity, unit",
    [name, quantity, unit],
  );
  return result.rows[0];
}

export async function updateCustomItem(
  db: Db,
  id: number,
  quantity: number | null,
  unit: string | null,
) {
  const result = await db.query(
    "UPDATE shopping_custom SET quantity = $1, unit = $2 WHERE id = $3",
    [quantity, unit, id],
  );
  if (result.rowCount === 0) {
    throw new HttpError(404, "Ez a tétel már nincs a listán");
  }
}

export async function setIngredientQuantity(
  db: Db,
  ingredientId: number,
  quantity: number,
  unit: string | null,
) {
  // A 0 mennyiségű tétel eltűnne a listáról, és nem lehetne visszahozni.
  // Levételként kezeljük, így a "visszaállítás" ezt is visszahozza.
  if (quantity === 0) {
    await removeShoppingItem(db, ingredientId);
    return;
  }

  const lines = await db.query(`${PLANNED_LINES} WHERE ri.ingredient_id = $1`, [
    ingredientId,
  ]);
  const wanted = toBaseUnit(quantity, unit);

  let calculated = 0;
  for (const line of lines.rows) {
    if (line.quantity === null) continue;
    const base = toBaseUnit(line.quantity, line.unit);
    if (base.group === wanted.group) calculated += base.amount;
  }

  // Ha egy recept sem kéri, az egész a felhasználó saját tétele. Különben a saját
  // rész legfeljebb annyi, amennyi a receptek fölött marad.
  await db.query(
    `INSERT INTO shopping_adjustment (ingredient_id, unit_group, amount, own_amount)
     VALUES ($1, $2, $3::numeric, CASE WHEN $4::boolean THEN $3::numeric ELSE 0 END)
     ON CONFLICT (household_id, ingredient_id, unit_group) DO UPDATE
     SET amount = EXCLUDED.amount,
         own_amount = CASE WHEN $4::boolean THEN EXCLUDED.amount
           ELSE greatest(least(shopping_adjustment.own_amount, EXCLUDED.amount), 0)
         END`,
    [ingredientId, wanted.group, wanted.amount - calculated, calculated === 0],
  );
}

// Ha egy hozzávalót már egy betervezett recept sem kér, a kézzel átírt
// mennyiségből csak a felhasználó saját tétele marad a listán.
export async function cleanUpAdjustments(db: Db) {
  await db.query(
    `WITH unplanned AS (
       UPDATE shopping_adjustment
       SET amount = own_amount
       WHERE own_amount > 0 AND amount <> own_amount AND ${NOT_PLANNED}
     )
     DELETE FROM shopping_adjustment WHERE own_amount <= 0 AND ${NOT_PLANNED}`,
  );
}

export async function deleteCustomItem(db: Db, id: number) {
  await db.query("DELETE FROM shopping_custom WHERE id = $1", [id]);
}

export async function saveShoppingOrder(db: Db, items: OrderItem[]) {
  await db.transaction(async (client) => {
    await client.query("DELETE FROM shopping_order");
    for (const [index, item] of items.entries()) {
      if (item.type === "ingredient") {
        // A SELECT miatt a közben törölt hozzávalót egyszerűen kihagyja.
        await client.query(
          `INSERT INTO shopping_order (ingredient_id, position)
           SELECT id, $2 FROM ingredients WHERE id = $1
           ON CONFLICT DO NOTHING`,
          [item.id, index],
        );
      } else {
        await client.query(
          "UPDATE shopping_custom SET position = $1 WHERE id = $2",
          [index, item.id],
        );
      }
    }
  });
}

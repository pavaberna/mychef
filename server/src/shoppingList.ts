import type { Db } from "./db";
import { HttpError } from "./errors";
import { sumIngredients, toBaseUnit, toDisplayUnit } from "./units";
import type { BoughtInput, OrderItem } from "./validation";

const BASE_UNITS: Record<string, string> = { tömeg: "g", térfogat: "ml" };

const PLANNED_LINES = `SELECT ri.ingredient_id, i.name, ri.quantity, ri.unit, so.position
  FROM meal_plan mp
  JOIN recipe_ingredients ri ON ri.recipe_id = mp.recipe_id
  JOIN ingredients i ON i.id = ri.ingredient_id
  LEFT JOIN shopping_order so ON so.ingredient_id = ri.ingredient_id`;

const GONE = "Ez a tétel már nincs a listán";

const NOT_PLANNED = `ingredient_id NOT IN (
  SELECT ri.ingredient_id
  FROM meal_plan mp
  JOIN recipe_ingredients ri ON ri.recipe_id = mp.recipe_id
)`;

function isEnough(bought: number | null, needed: number | null) {
  if (needed === null) return true;
  return bought !== null && bought >= needed - 0.005;
}

export async function getShoppingList(db: Db) {
  const lines = await db.query(
    `${PLANNED_LINES} ORDER BY i.name, ri.unit, ri.recipe_id`,
  );
  const custom = await db.query(
    "SELECT id, name, quantity, unit, position, bought FROM shopping_custom ORDER BY id",
  );
  const adjustmentRows = await db.query(
    `SELECT sa.ingredient_id, sa.unit_group, sa.amount, i.name, so.position
     FROM shopping_adjustment sa
     JOIN ingredients i ON i.id = sa.ingredient_id
     LEFT JOIN shopping_order so ON so.ingredient_id = sa.ingredient_id`,
  );
  const removedRows = await db.query(
    "SELECT ingredient_id, unit_group FROM shopping_removed",
  );
  const boughtRows = await db.query(
    "SELECT ingredient_id, unit_group, amount FROM shopping_bought",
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

  const removed = new Set<string>(
    removedRows.rows.map((row) => `${row.ingredient_id}-${row.unit_group}`),
  );
  const boughtAmounts = new Map<string, number | null>(
    boughtRows.rows.map((row) => [
      `${row.ingredient_id}-${row.unit_group}`,
      row.amount,
    ]),
  );

  const summed = sumIngredients(allLines, adjustments);
  const visible = summed.filter(
    (item) => !removed.has(`${item.ingredient_id}-${item.group}`),
  );
  const ingredientItems = visible.map((item) => {
    const boughtAmount = boughtAmounts.get(
      `${item.ingredient_id}-${item.group}`,
    );
    const bought =
      boughtAmount !== undefined && isEnough(boughtAmount, item.amount);
    return {
      type: "ingredient",
      id: item.ingredient_id,
      group: item.group,
      name: item.name,
      amount: item.amount,
      quantity: item.quantity,
      unit: item.unit,
      position: positions.get(item.ingredient_id) ?? null,
      bought,
      have:
        !bought && boughtAmount
          ? toDisplayUnit(item.group, boughtAmount)
          : null,
    };
  });

  const customItems = custom.rows.map((item) => ({
    type: "custom",
    id: item.id,
    group: "",
    amount: null,
    name: item.name,
    quantity: item.quantity,
    unit: item.unit,
    position: item.position,
    bought: item.bought,
    have: null,
  }));

  const items = [...ingredientItems, ...customItems].sort(
    (a, b) => (a.position ?? Infinity) - (b.position ?? Infinity),
  );

  return { items, removedCount: summed.length - visible.length };
}

export async function removeShoppingItem(
  db: Db,
  ingredientId: number,
  group: string,
) {
  await db.transaction(async (client) => {
    for (const table of ["shopping_adjustment", "shopping_bought"]) {
      await client.query(
        `DELETE FROM ${table} WHERE ingredient_id = $1 AND unit_group = $2`,
        [ingredientId, group],
      );
    }
    await client.query(
      `INSERT INTO shopping_removed (ingredient_id, unit_group)
       VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [ingredientId, group],
    );
  });
}

export async function setBought(db: Db, input: BoughtInput) {
  if (input.type === "custom") {
    const result = await db.query(
      "UPDATE shopping_custom SET bought = $1 WHERE id = $2",
      [input.bought, input.id],
    );
    if (result.rowCount === 0) throw new HttpError(404, GONE);
    return;
  }

  if (!input.bought) {
    await db.query(
      "DELETE FROM shopping_bought WHERE ingredient_id = $1 AND unit_group = $2",
      [input.id, input.group],
    );
    return;
  }

  const { items } = await getShoppingList(db);
  const item = items.find(
    (item) =>
      item.type === "ingredient" &&
      item.id === input.id &&
      item.group === input.group,
  );
  if (!item) throw new HttpError(404, GONE);
  const sameAsSeen =
    item.quantity === input.quantity && item.unit === input.unit;
  const amount =
    sameAsSeen || input.quantity === null
      ? item.amount
      : toBaseUnit(input.quantity, input.unit).amount;
  await db.query(
    `INSERT INTO shopping_bought (ingredient_id, unit_group, amount)
     VALUES ($1, $2, $3)
     ON CONFLICT (household_id, ingredient_id, unit_group)
     DO UPDATE SET amount = EXCLUDED.amount`,
    [input.id, input.group, amount],
  );
}

export async function clearBought(db: Db) {
  await db.transaction(async (client) => {
    await client.query("DELETE FROM shopping_bought");
    await client.query(
      "UPDATE shopping_custom SET bought = false WHERE bought",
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
    `UPDATE shopping_custom
     SET bought = bought AND quantity IS NOT DISTINCT FROM $1::numeric
           AND unit IS NOT DISTINCT FROM $2::text,
         quantity = $1::numeric, unit = $2::text
     WHERE id = $3`,
    [quantity, unit, id],
  );
  if (result.rowCount === 0) {
    throw new HttpError(404, GONE);
  }
}

export async function setIngredientQuantity(
  db: Db,
  ingredientId: number,
  quantity: number,
  unit: string | null,
) {
  if (quantity === 0) {
    await removeShoppingItem(db, ingredientId, toBaseUnit(0, unit).group);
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

export async function cleanUpShoppingList(db: Db) {
  await db.query(
    `WITH unplanned AS (
       UPDATE shopping_adjustment
       SET amount = own_amount
       WHERE own_amount > 0 AND amount <> own_amount AND ${NOT_PLANNED}
     )
     DELETE FROM shopping_adjustment WHERE own_amount <= 0 AND ${NOT_PLANNED}`,
  );
  await cleanUpBought(db);
}

async function cleanUpBought(db: Db) {
  const { items } = await getShoppingList(db);
  const needed = items.filter((item) => item.type === "ingredient");
  await db.query(
    `DELETE FROM shopping_bought
     WHERE NOT (ingredient_id::text || '-' || unit_group = ANY($1::text[]))`,
    [needed.map((item) => `${item.id}-${item.group}`)],
  );
  for (const item of needed) {
    if (!item.bought || item.quantity === null) continue;
    await db.query(
      `UPDATE shopping_bought SET amount = least(amount, $3::numeric)
       WHERE ingredient_id = $1 AND unit_group = $2`,
      [item.id, item.group, item.amount],
    );
  }
}

export async function deleteCustomItem(db: Db, id: number) {
  await db.query("DELETE FROM shopping_custom WHERE id = $1", [id]);
}

export async function saveShoppingOrder(db: Db, items: OrderItem[]) {
  await db.transaction(async (client) => {
    await client.query("DELETE FROM shopping_order");
    for (const [index, item] of items.entries()) {
      if (item.type === "ingredient") {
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

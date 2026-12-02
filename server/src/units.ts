type UnitInfo = { group: string; factor: number };

const UNITS: Record<string, UnitInfo> = {
  g: { group: "tömeg", factor: 1 },
  dkg: { group: "tömeg", factor: 10 },
  kg: { group: "tömeg", factor: 1000 },
  ml: { group: "térfogat", factor: 1 },
  dl: { group: "térfogat", factor: 100 },
  l: { group: "térfogat", factor: 1000 },
};

const SPOON_UNITS = ["mk", "tk", "ek"];

export type IngredientLine = {
  ingredient_id: number;
  name: string;
  quantity: number | null;
  unit: string | null;
};

function round(value: number) {
  return Math.round(value * 100) / 100;
}

function toDisplayUnit(group: string, amount: number) {
  if (group === "tömeg") {
    if (amount >= 1000) return { quantity: round(amount / 1000), unit: "kg" };
    if (amount >= 10) return { quantity: round(amount / 10), unit: "dkg" };
    return { quantity: round(amount), unit: "g" };
  }
  if (group === "térfogat") {
    if (amount >= 1000) return { quantity: round(amount / 1000), unit: "l" };
    if (amount >= 100) return { quantity: round(amount / 100), unit: "dl" };
    return { quantity: round(amount), unit: "ml" };
  }
  return { quantity: round(amount), unit: group || null };
}

export function sumIngredients(lines: IngredientLine[]) {
  const totals = new Map<
    string,
    {
      ingredient_id: number;
      name: string;
      group: string;
      amount: number | null;
    }
  >();

  for (const line of lines) {
    const info = line.unit ? UNITS[line.unit] : undefined;
    const isSpoon = line.unit !== null && SPOON_UNITS.includes(line.unit);
    const group = isSpoon ? "kanál" : info ? info.group : (line.unit ?? "");
    const key = `${line.ingredient_id}-${group}`;
    const total = totals.get(key) ?? {
      ingredient_id: line.ingredient_id,
      name: line.name,
      group,
      amount: null,
    };

    if (line.quantity !== null && !isSpoon) {
      total.amount =
        (total.amount ?? 0) + line.quantity * (info ? info.factor : 1);
    }
    totals.set(key, total);
  }

  return [...totals.values()].map((total) =>
    total.amount === null
      ? {
          ingredient_id: total.ingredient_id,
          name: total.name,
          quantity: null,
          unit: null,
        }
      : {
          ingredient_id: total.ingredient_id,
          name: total.name,
          ...toDisplayUnit(total.group, total.amount),
        },
  );
}

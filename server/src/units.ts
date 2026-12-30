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

export function toDisplayUnit(group: string, amount: number) {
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

export function toBaseUnit(quantity: number, unit: string | null) {
  const info = unit ? UNITS[unit] : undefined;
  return {
    group: info ? info.group : (unit ?? ""),
    amount: quantity * (info ? info.factor : 1),
  };
}

export function sumIngredients(
  lines: IngredientLine[],
  adjustments = new Map<string, number>(),
) {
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
    const isSpoon = line.unit !== null && SPOON_UNITS.includes(line.unit);
    const base = toBaseUnit(line.quantity ?? 0, line.unit);
    const group = isSpoon ? "kanál" : base.group;
    const key = `${line.ingredient_id}-${group}`;
    const total = totals.get(key) ?? {
      ingredient_id: line.ingredient_id,
      name: line.name,
      group,
      amount: null,
    };

    if (line.quantity !== null && !isSpoon) {
      total.amount = (total.amount ?? 0) + base.amount;
    }
    totals.set(key, total);
  }

  for (const [key, total] of totals) {
    if (total.amount !== null) {
      total.amount += adjustments.get(key) ?? 0;
    }
  }

  // Mennyiség nélkül ("só", "1 tk só") egy hozzávaló csak egyszer szerepeljen,
  // és csak akkor, ha nincs belőle mennyiséggel megadott tétel is.
  const listed = new Set<number>();
  for (const total of totals.values()) {
    if (total.amount !== null && total.amount > 0) {
      listed.add(total.ingredient_id);
    }
  }

  return [...totals.values()]
    .filter((total) => {
      if (total.amount !== null) return total.amount > 0;
      if (listed.has(total.ingredient_id)) return false;
      listed.add(total.ingredient_id);
      return true;
    })
    .map((total) =>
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

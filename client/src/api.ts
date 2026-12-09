import { useEffect, useState } from "react";
import {
  UNITS,
  type CatalogIngredient,
  type MealPlanEntry,
  type NewRecipeInput,
  type Recipe,
  type ShoppingItem,
  type ShoppingListData,
} from "./types";

export async function fetchRecipes(): Promise<Recipe[]> {
  const response = await fetch("/api/recipes");

  if (!response.ok) {
    throw new Error(`A receptek lekérése nem sikerült (${response.status}).`);
  }

  return (await response.json()) as Recipe[];
}

function toFormData(
  input: NewRecipeInput,
  image: File | null,
  removeImage = false,
) {
  const formData = new FormData();
  formData.append("name", input.name);
  formData.append("description", input.description);
  formData.append("sourceUrl", input.sourceUrl);
  formData.append("ingredients", JSON.stringify(input.ingredients));
  if (image) formData.append("image", image);
  if (removeImage) formData.append("removeImage", "true");
  return formData;
}

export async function createRecipe(
  input: NewRecipeInput,
  image: File | null,
): Promise<void> {
  const response = await fetch("/api/recipes", {
    method: "POST",
    body: toFormData(input, image),
  });

  if (!response.ok) {
    const errorData = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;

    throw new Error(
      errorData?.error ?? `A recept mentése nem sikerült (${response.status}).`,
    );
  }
}

export async function updateRecipe(
  id: number,
  input: NewRecipeInput,
  image: File | null,
  removeImage: boolean,
): Promise<void> {
  const response = await fetch(`/api/recipes/${id}`, {
    method: "PUT",
    body: toFormData(input, image, removeImage),
  });

  if (!response.ok) {
    const errorData = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;

    throw new Error(
      errorData?.error ?? `A recept mentése nem sikerült (${response.status}).`,
    );
  }
}

export async function fetchIngredients(): Promise<CatalogIngredient[]> {
  const response = await fetch("/api/ingredients");

  if (!response.ok) {
    throw new Error(`A hozzávalók lekérése nem sikerült (${response.status}).`);
  }

  return (await response.json()) as CatalogIngredient[];
}

export async function fetchMealPlan(): Promise<MealPlanEntry[]> {
  const response = await fetch("/api/meal-plan");

  if (!response.ok) {
    throw new Error(`A menü lekérése nem sikerült (${response.status}).`);
  }

  return (await response.json()) as MealPlanEntry[];
}

export async function addToMealPlan(recipeId: number): Promise<void> {
  const response = await fetch(`/api/meal-plan/${recipeId}`, {
    method: "POST",
  });

  if (!response.ok) {
    throw new Error(`A menübe tétel nem sikerült (${response.status}).`);
  }
}

export async function removeFromMealPlan(recipeId: number): Promise<void> {
  const response = await fetch(`/api/meal-plan/${recipeId}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error(`A menüből törlés nem sikerült (${response.status}).`);
  }
}

export async function deleteRecipe(id: number): Promise<void> {
  const response = await fetch(`/api/recipes/${id}`, { method: "DELETE" });

  if (!response.ok) {
    throw new Error(`A recept törlése nem sikerült (${response.status}).`);
  }
}

export async function fetchShoppingList(): Promise<ShoppingListData> {
  const response = await fetch("/api/shopping-list");

  if (!response.ok) {
    throw new Error(
      `A bevásárlólista lekérése nem sikerült (${response.status}).`,
    );
  }

  return (await response.json()) as ShoppingListData;
}

export async function removeShoppingItem(ingredientId: number): Promise<void> {
  const response = await fetch(`/api/shopping-list/items/${ingredientId}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error(`A tétel törlése nem sikerült (${response.status}).`);
  }
}

export async function restoreShoppingItems(): Promise<void> {
  const response = await fetch("/api/shopping-list/removed", {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error(`A visszaállítás nem sikerült (${response.status}).`);
  }
}

export async function fetchUnits(): Promise<string[]> {
  const response = await fetch("/api/units");

  if (!response.ok) {
    throw new Error(
      `A mértékegységek lekérése nem sikerült (${response.status}).`,
    );
  }

  return (await response.json()) as string[];
}

export async function addUnit(name: string): Promise<string> {
  const response = await fetch("/api/units", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });

  if (!response.ok) {
    throw new Error(
      `A mértékegység mentése nem sikerült (${response.status}).`,
    );
  }

  return (await response.json()) as string;
}

export async function deleteUnit(name: string): Promise<void> {
  const response = await fetch(`/api/units/${encodeURIComponent(name)}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    const errorData = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;

    throw new Error(
      errorData?.error ??
        `A mértékegység törlése nem sikerült (${response.status}).`,
    );
  }
}

export function useUnits() {
  const [custom, setCustom] = useState<string[]>([]);

  useEffect(() => {
    fetchUnits().then(setCustom);
  }, []);

  const units = [...UNITS, ...custom.filter((unit) => !UNITS.includes(unit))];

  function add(unit: string) {
    if (!units.includes(unit)) setCustom([...custom, unit]);
  }

  function remove(unit: string) {
    setCustom(custom.filter((item) => item !== unit));
  }

  return { units, custom, add, remove };
}

export async function addCustomItem(
  name: string,
  quantity: number | null,
  unit: string | null,
): Promise<void> {
  const response = await fetch("/api/shopping-list/custom", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, quantity, unit }),
  });

  if (!response.ok) {
    throw new Error(`A tétel mentése nem sikerült (${response.status}).`);
  }
}

export async function deleteCustomItem(id: number): Promise<void> {
  const response = await fetch(`/api/shopping-list/custom/${id}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error(`A tétel törlése nem sikerült (${response.status}).`);
  }
}

export async function saveShoppingOrder(items: ShoppingItem[]): Promise<void> {
  const response = await fetch("/api/shopping-list/order", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      items: items.map((item) => ({ type: item.type, id: item.id })),
    }),
  });

  if (!response.ok) {
    throw new Error(`A sorrend mentése nem sikerült (${response.status}).`);
  }
}

export async function setMealPlanDate(
  recipeId: number,
  planDate: string | null,
): Promise<void> {
  const response = await fetch(`/api/meal-plan/${recipeId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ planDate }),
  });

  if (!response.ok) {
    throw new Error(`A nap mentése nem sikerült (${response.status}).`);
  }
}

export async function updateShoppingQuantity(
  item: ShoppingItem,
  quantity: number | null,
  unit: string | null,
): Promise<void> {
  const url =
    item.type === "ingredient"
      ? `/api/shopping-list/items/${item.id}`
      : `/api/shopping-list/custom/${item.id}`;
  const response = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ quantity, unit }),
  });

  if (!response.ok) {
    throw new Error(`A mennyiség mentése nem sikerült (${response.status}).`);
  }
}

import { useEffect, useState } from "react";
import {
  UNITS,
  type CatalogIngredient,
  type MealPlanEntry,
  type NewRecipeInput,
  type Recipe,
  type Session,
  type ShoppingItem,
  type ShoppingListData,
  type User,
} from "./types";

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Ismeretlen hiba";
}

// Az AuthGate állítja be: akkor fut le, ha a szerver szerint nem vagyunk belépve.
let onSignedOut = () => {};
export function setSignedOutHandler(handler: () => void) {
  onSignedOut = handler;
}

// Minden kérés ezen megy át. Hiba esetén a szerver üzenetét dobja tovább,
// ha az nincs, akkor a megadott általános üzenetet.
async function request<T = void>(
  url: string,
  failMessage: string,
  options?: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, options);
  } catch {
    throw new Error(`${failMessage} Nincs kapcsolat a szerverrel.`);
  }

  if (!response.ok) {
    if (response.status === 401) onSignedOut();
    const data = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(data?.error ?? `${failMessage} (${response.status})`);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function json(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export function fetchSession() {
  return request<Session>("/api/auth/session", "A betöltés nem sikerült.");
}

export function signInWithGoogle(credential: string) {
  return request<{ user: User }>(
    "/api/auth/google",
    "A belépés nem sikerült.",
    json("POST", { credential }),
  );
}

export function signOut() {
  return request("/api/auth/logout", "A kijelentkezés nem sikerült.", {
    method: "POST",
  });
}

export function fetchRecipes() {
  return request<Recipe[]>("/api/recipes", "A receptek lekérése nem sikerült.");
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

export async function createRecipe(input: NewRecipeInput, image: File | null) {
  await request("/api/recipes", "A recept mentése nem sikerült.", {
    method: "POST",
    body: toFormData(input, image),
  });
}

export function updateRecipe(
  id: number,
  input: NewRecipeInput,
  image: File | null,
  removeImage: boolean,
) {
  return request(`/api/recipes/${id}`, "A recept mentése nem sikerült.", {
    method: "PUT",
    body: toFormData(input, image, removeImage),
  });
}

export function deleteRecipe(id: number) {
  return request(`/api/recipes/${id}`, "A recept törlése nem sikerült.", {
    method: "DELETE",
  });
}

export function addCookedDate(recipeId: number, date: string) {
  return request(
    `/api/recipes/${recipeId}/cooked/${date}`,
    "A nap felvétele nem sikerült.",
    { method: "PUT" },
  );
}

export function removeCookedDate(recipeId: number, date: string) {
  return request(
    `/api/recipes/${recipeId}/cooked/${date}`,
    "A nap törlése nem sikerült.",
    { method: "DELETE" },
  );
}

export function fetchIngredients() {
  return request<CatalogIngredient[]>(
    "/api/ingredients",
    "A hozzávalók lekérése nem sikerült.",
  );
}

export function fetchMealPlan() {
  return request<MealPlanEntry[]>(
    "/api/meal-plan",
    "A menü lekérése nem sikerült.",
  );
}

export function addToMealPlan(recipeId: number) {
  return request(`/api/meal-plan/${recipeId}`, "A menübe tétel nem sikerült.", {
    method: "POST",
  });
}

export function removeFromMealPlan(recipeId: number) {
  return request(
    `/api/meal-plan/${recipeId}`,
    "A menüből törlés nem sikerült.",
    { method: "DELETE" },
  );
}

export function setMealPlanDate(recipeId: number, planDate: string | null) {
  return request(
    `/api/meal-plan/${recipeId}`,
    "A nap mentése nem sikerült.",
    json("PUT", { planDate }),
  );
}

export function fetchShoppingList() {
  return request<ShoppingListData>(
    "/api/shopping-list",
    "A bevásárlólista lekérése nem sikerült.",
  );
}

export function removeShoppingItem(ingredientId: number) {
  return request(
    `/api/shopping-list/items/${ingredientId}`,
    "A tétel törlése nem sikerült.",
    { method: "DELETE" },
  );
}

export function restoreShoppingItems() {
  return request(
    "/api/shopping-list/removed",
    "A visszaállítás nem sikerült.",
    { method: "DELETE" },
  );
}

export async function addCustomItem(
  name: string,
  quantity: number | null,
  unit: string | null,
) {
  await request(
    "/api/shopping-list/custom",
    "A tétel mentése nem sikerült.",
    json("POST", { name, quantity, unit }),
  );
}

export function deleteCustomItem(id: number) {
  return request(
    `/api/shopping-list/custom/${id}`,
    "A tétel törlése nem sikerült.",
    { method: "DELETE" },
  );
}

export function saveShoppingOrder(items: ShoppingItem[]) {
  return request(
    "/api/shopping-list/order",
    "A sorrend mentése nem sikerült.",
    json("PUT", { items: items.map(({ type, id }) => ({ type, id })) }),
  );
}

export function updateShoppingQuantity(
  item: ShoppingItem,
  quantity: number | null,
  unit: string | null,
) {
  const group = item.type === "ingredient" ? "items" : "custom";
  return request(
    `/api/shopping-list/${group}/${item.id}`,
    "A mennyiség mentése nem sikerült.",
    json("PUT", { quantity, unit }),
  );
}

export function fetchUnits() {
  return request<string[]>(
    "/api/units",
    "A mértékegységek lekérése nem sikerült.",
  );
}

export function addUnit(name: string) {
  return request<string>(
    "/api/units",
    "A mértékegység mentése nem sikerült.",
    json("POST", { name }),
  );
}

export function deleteUnit(name: string) {
  return request(
    `/api/units/${encodeURIComponent(name)}`,
    "A mértékegység törlése nem sikerült.",
    { method: "DELETE" },
  );
}

export function useUnits() {
  const [custom, setCustom] = useState<string[]>([]);

  useEffect(() => {
    // Ha nem sikerül, a beépített mértékegységek akkor is használhatók.
    fetchUnits().then(setCustom, console.error);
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

import { useEffect, useState } from "react";
import {
  UNITS,
  type AdminOverview,
  type CatalogIngredient,
  type HouseholdChoice,
  type MealPlanEntry,
  type MyHousehold,
  type NewRecipeInput,
  type Recipe,
  type Session,
  type ShoppingItem,
  type ShoppingListData,
  type User,
} from "./types";

export class ApiError extends Error {
  readonly request?: "allowed" | "pending" | "denied";

  constructor(message: string, request?: ApiError["request"]) {
    super(message);
    this.request = request;
  }
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Ismeretlen hiba";
}

let onSignedOut = () => {};
export function setSignedOutHandler(handler: () => void) {
  onSignedOut = handler;
}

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
      request?: ApiError["request"];
    } | null;
    throw new ApiError(
      data?.error ?? `${failMessage} (${response.status})`,
      data?.request,
    );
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

export function requestAccess(credential: string) {
  return request(
    "/api/auth/request",
    "A kérelem elküldése nem sikerült.",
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

export function fetchVersion() {
  return request<string>("/api/version", "A frissítés nem sikerült.");
}

export function setBought(item: ShoppingItem, bought: boolean) {
  const { type, id, group, quantity, unit } = item;
  return request(
    "/api/shopping-list/bought",
    "A pipa mentése nem sikerült.",
    json("PUT", { type, id, group, quantity, unit, bought }),
  );
}

export function clearBought() {
  return request("/api/shopping-list/bought", "A pipák törlése nem sikerült.", {
    method: "DELETE",
  });
}

export function removeShoppingItem(item: ShoppingItem) {
  return request(
    `/api/shopping-list/items/${item.id}?group=${encodeURIComponent(item.group)}`,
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

export function fetchHousehold() {
  return request<MyHousehold>(
    "/api/household",
    "A háztartás lekérése nem sikerült.",
  );
}

export function renameHousehold(name: string) {
  return request(
    "/api/household",
    "A név mentése nem sikerült.",
    json("PUT", { name }),
  );
}

export function addMember(email: string) {
  return request<{ id: number }>(
    "/api/household/members",
    "A felvétel nem sikerült.",
    json("POST", { email }),
  );
}

export function removeMember(id: number) {
  return request(
    `/api/household/members/${id}`,
    "Az eltávolítás nem sikerült.",
    { method: "DELETE" },
  );
}

export function fetchAdminOverview() {
  return request<AdminOverview>(
    "/api/admin",
    "A felhasználók lekérése nem sikerült.",
  );
}

const ADMIN_FAIL = "A módosítás nem sikerült.";

export const admin = {
  addUser: (email: string, household: HouseholdChoice) =>
    request<{ id: number }>(
      "/api/admin/users",
      "A felvétel nem sikerült.",
      json("POST", { email, household }),
    ),
  setActive: (id: number, active: boolean) =>
    request(
      `/api/admin/users/${id}/active`,
      ADMIN_FAIL,
      json("PUT", { active }),
    ),
  moveUser: (id: number, household: HouseholdChoice) =>
    request(
      `/api/admin/users/${id}/household`,
      ADMIN_FAIL,
      json("PUT", { household }),
    ),
  signOutUser: (id: number) =>
    request(`/api/admin/users/${id}/sign-out`, ADMIN_FAIL, { method: "POST" }),
  deleteUser: (id: number) =>
    request(`/api/admin/users/${id}`, ADMIN_FAIL, { method: "DELETE" }),
  renameHousehold: (id: number, name: string) =>
    request(`/api/admin/households/${id}`, ADMIN_FAIL, json("PUT", { name })),
  setInviteLimit: (id: number, limit: number) =>
    request(
      `/api/admin/households/${id}/limit`,
      ADMIN_FAIL,
      json("PUT", { limit }),
    ),
  deleteHousehold: (id: number) =>
    request(`/api/admin/households/${id}`, ADMIN_FAIL, { method: "DELETE" }),
  setRegistrationOpen: (open: boolean) =>
    request("/api/admin/registration", ADMIN_FAIL, json("PUT", { open })),
  approveRequest: (id: number, household: HouseholdChoice) =>
    request(
      `/api/admin/requests/${id}/approve`,
      ADMIN_FAIL,
      json("POST", { household }),
    ),
  rejectRequest: (id: number) =>
    request(`/api/admin/requests/${id}/reject`, ADMIN_FAIL, {
      method: "POST",
    }),
  deleteRequest: (id: number) =>
    request(`/api/admin/requests/${id}`, ADMIN_FAIL, { method: "DELETE" }),
};

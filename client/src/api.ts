import type {
  CatalogIngredient,
  MealPlanEntry,
  NewRecipeInput,
  Recipe,
} from "./types";

export async function fetchRecipes(): Promise<Recipe[]> {
  const response = await fetch("/api/recipes");

  if (!response.ok) {
    throw new Error(`A receptek lekérése nem sikerült (${response.status}).`);
  }

  return (await response.json()) as Recipe[];
}

function toFormData(input: NewRecipeInput, image: File | null) {
  const formData = new FormData();
  formData.append("name", input.name);
  formData.append("description", input.description);
  formData.append("ingredients", JSON.stringify(input.ingredients));
  if (image) formData.append("image", image);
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
): Promise<void> {
  const response = await fetch(`/api/recipes/${id}`, {
    method: "PUT",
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

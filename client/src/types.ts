export type RecipeIngredient = {
  id: number;
  name: string;
  category: string | null;
  quantity: number | null;
  unit: string | null;
};

export type Recipe = {
  id: number;
  name: string;
  description: string | null;
  image_path: string | null;
  created_at: string;
  ingredients: RecipeIngredient[];
};

export type NewRecipeInput = {
  name: string;
  description: string;
  ingredients: {
    name: string;
    quantity: number | null;
    unit: string | null;
  }[];
};

export type CatalogIngredient = {
  id: number;
  name: string;
  category: string | null;
};

export type MealPlanEntry = {
  recipe_id: number;
  plan_date: string | null;
};

export type ShoppingItem = {
  type: "ingredient" | "custom";
  id: number;
  name: string;
  quantity: number | null;
  unit: string | null;
};

export type ShoppingListData = {
  items: ShoppingItem[];
  removedCount: number;
};

export const UNITS = [
  "g",
  "dkg",
  "kg",
  "ml",
  "dl",
  "l",
  "db",
  "ek",
  "tk",
  "mk",
  "csomag",
];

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
  source_url: string | null;
  preview_title: string | null;
  preview_image: string | null;
  created_at: string;
  // A főzések napjai, a legutóbbi elöl.
  cooked_dates: string[];
  ingredients: RecipeIngredient[];
};

export type NewRecipeInput = {
  name: string;
  description: string;
  sourceUrl: string;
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

export function itemKey(item: ShoppingItem) {
  return `${item.type}-${item.id}-${item.unit}`;
}

export type User = {
  id: number;
  email: string;
  name: string | null;
  isAdmin: boolean;
};

export type Session = {
  user: User | null;
  googleClientId: string;
};

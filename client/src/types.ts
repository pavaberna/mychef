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
  group: string;
  name: string;
  quantity: number | null;
  unit: string | null;
  bought: boolean;
  have: { quantity: number; unit: string | null } | null;
};

export type ShoppingListData = {
  items: ShoppingItem[];
  removedCount: number;
};

export function itemKey(item: ShoppingItem) {
  return `${item.type}-${item.id}-${item.group}`;
}

export type User = {
  id: number;
  householdId: number;
  email: string;
  name: string | null;
  isAdmin: boolean;
  needsSetup: boolean;
};

export type Session = {
  user: User | null;
  googleClientId: string;
  pendingRequests: number;
};

export type AdminUser = Omit<User, "needsSetup"> & {
  isOwner: boolean;
  active: boolean;
  deviceCount: number;
  lastSeenAt: string | null;
};

export type Household = {
  id: number;
  name: string;
  recipeCount: number;
  imagesUsed: number;
  inviteLimit: number;
  setupDone: boolean;
  users: AdminUser[];
};

export type AccessRequest = {
  id: number;
  email: string;
  name: string | null;
  rejected: boolean;
  createdAt: string;
};

export type AdminOverview = {
  registrationOpen: boolean;
  households: Household[];
  requests: AccessRequest[];
};

export type HouseholdChoice = { id: number } | { new: true };

export type Member = {
  id: number;
  email: string;
  name: string | null;
  isOwner: boolean;
  active: boolean;
  hasJoined: boolean;
};

export type MyHousehold = {
  name: string;
  inviteLimit: number;
  members: Member[];
  imagesUsed: number;
  imageQuota: number;
};

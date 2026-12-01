export type Ingredient = {
  id: number;
  name: string;
  category: string | null;
  quantity: number | null;
  unit: string | null;
};

export type Recipe = {
  id: number;
  name: string;
  image_path: string | null;
  created_at: string;
  ingredients: Ingredient[];
};

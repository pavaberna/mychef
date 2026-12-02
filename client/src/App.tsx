import { useEffect, useState } from "react";
import { ChefHat } from "lucide-react";
import {
  addToMealPlan,
  fetchMealPlan,
  fetchRecipes,
  removeFromMealPlan,
  deleteRecipe,
  fetchShoppingList,
} from "./api";
import { ShoppingList } from "./ShoppingList";
import { ConfirmDialog } from "./ConfirmDialog";
import { RecipeCard } from "./RecipeCard";
import { RecipeForm } from "./RecipeForm";
import { MealPlanner } from "./MealPlanner";
import { ShoppingTrip } from "./ShoppingTrip";
import type { MealPlanEntry, Recipe, ShoppingListData } from "./types";

function navClass(active: boolean) {
  return `border-b-2 py-1 font-medium transition-colors ${
    active
      ? "border-emerald-600 text-emerald-700"
      : "border-transparent text-stone-500 hover:text-stone-800"
  }`;
}

function App() {
  const [view, setView] = useState<"recipes" | "menu" | "shopping">("recipes");
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [mealPlan, setMealPlan] = useState<MealPlanEntry[]>([]);
  const [recipeToDelete, setRecipeToDelete] = useState<Recipe | null>(null);
  const [shoppingList, setShoppingList] = useState<ShoppingListData>({
    items: [],
    removedCount: 0,
  });

  function loadRecipes() {
    fetchRecipes().then(setRecipes);
  }

  function loadMealPlan() {
    fetchMealPlan().then(setMealPlan);
  }

  function loadShoppingList() {
    return fetchShoppingList().then(setShoppingList);
  }

  function openNewForm() {
    setEditingRecipe(null);
    setFormOpen(true);
  }

  function openEditForm(recipe: Recipe) {
    setEditingRecipe(recipe);
    setFormOpen(true);
  }

  useEffect(() => {
    loadRecipes();
    loadMealPlan();
    loadShoppingList();
  }, []);

  const selectedIds = mealPlan.map((entry) => entry.recipe_id);

  async function toggleRecipe(id: number) {
    if (selectedIds.includes(id)) {
      await removeFromMealPlan(id);
    } else {
      await addToMealPlan(id);
    }
    loadMealPlan();
    loadShoppingList();
  }

  function handleDelete(recipe: Recipe) {
    setRecipeToDelete(recipe);
  }

  async function confirmDelete() {
    if (!recipeToDelete) return;

    await deleteRecipe(recipeToDelete.id);
    setRecipeToDelete(null);
    loadRecipes();
    loadMealPlan();
    loadShoppingList();
  }

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="border-b border-stone-200 bg-white shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-10 px-6 py-4">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-stone-800">
            <ChefHat className="h-7 w-7 text-emerald-600" />
            MyChef
          </h1>

          <nav className="flex gap-6">
            <button
              onClick={() => setView("recipes")}
              className={navClass(view === "recipes")}
            >
              Receptjeim
            </button>
            <button
              onClick={() => setView("menu")}
              className={navClass(view === "menu")}
            >
              Menütervező
            </button>
            <button
              onClick={() => setView("shopping")}
              className={navClass(view === "shopping")}
            >
              Bevásárlólista
            </button>
          </nav>

          <button
            onClick={openNewForm}
            className="ml-auto rounded-lg bg-emerald-600 px-4 py-2 text-white hover:bg-emerald-700"
          >
            + Új recept
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl p-6">
        {view === "shopping" ? (
          <ShoppingTrip list={shoppingList} />
        ) : view === "menu" ? (
          <MealPlanner
            recipes={recipes}
            mealPlan={mealPlan}
            onChanged={loadMealPlan}
          />
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-[1fr_400px]">
            {recipes.length === 0 ? (
              <button
                onClick={openNewForm}
                className="w-full rounded-2xl border-2 border-dashed border-stone-300 p-12 text-stone-500 hover:border-emerald-500 hover:text-emerald-600"
              >
                Még nincs recepted. Kattints ide, és add hozzá az elsőt!
              </button>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {recipes.map((recipe) => (
                  <RecipeCard
                    key={recipe.id}
                    recipe={recipe}
                    selected={selectedIds.includes(recipe.id)}
                    onToggle={() => toggleRecipe(recipe.id)}
                    onEdit={() => openEditForm(recipe)}
                    onDelete={() => handleDelete(recipe)}
                  />
                ))}
              </div>
            )}

            <ShoppingList list={shoppingList} onChanged={loadShoppingList} />
          </div>
        )}
      </main>

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
          <div className="my-8 w-full max-w-3xl">
            <RecipeForm
              recipe={editingRecipe}
              onSaved={() => {
                setFormOpen(false);
                loadRecipes();
                loadShoppingList();
              }}
              onCancel={() => setFormOpen(false)}
            />
          </div>
        </div>
      )}

      {recipeToDelete && (
        <ConfirmDialog
          title="Recept törlése"
          message={`Biztosan törlöd a(z) „${recipeToDelete.name}” receptet? Ez nem vonható vissza.`}
          confirmLabel="Törlés"
          onConfirm={confirmDelete}
          onCancel={() => setRecipeToDelete(null)}
        />
      )}
    </div>
  );
}

export default App;

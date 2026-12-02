import { useEffect, useState } from "react";
import {
  addToMealPlan,
  fetchMealPlan,
  fetchRecipes,
  removeFromMealPlan,
  deleteRecipe,
} from "./api";
import { ConfirmDialog } from "./ConfirmDialog";
import { RecipeCard } from "./RecipeCard";
import { RecipeForm } from "./RecipeForm";
import type { MealPlanEntry, Recipe } from "./types";

function App() {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [mealPlan, setMealPlan] = useState<MealPlanEntry[]>([]);
  const [recipeToDelete, setRecipeToDelete] = useState<Recipe | null>(null);

  function loadRecipes() {
    fetchRecipes().then(setRecipes);
  }

  function loadMealPlan() {
    fetchMealPlan().then(setMealPlan);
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
  }, []);

  const selectedIds = mealPlan.map((entry) => entry.recipe_id);

  async function toggleRecipe(id: number) {
    if (selectedIds.includes(id)) {
      await removeFromMealPlan(id);
    } else {
      await addToMealPlan(id);
    }
    loadMealPlan();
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
  }

  const selectedRecipes = recipes.filter((recipe) =>
    selectedIds.includes(recipe.id),
  );

  return (
    <main className="min-h-screen bg-stone-50 p-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex items-center justify-between">
          <h1 className="text-3xl font-bold text-stone-800">MyChef</h1>
          <button
            onClick={openNewForm}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-white hover:bg-emerald-700"
          >
            + Új recept
          </button>
        </header>

        {recipes.length === 0 ? (
          <button
            onClick={openNewForm}
            className="w-full rounded-2xl border-2 border-dashed border-stone-300 p-12 text-stone-500 hover:border-emerald-500 hover:text-emerald-600"
          >
            Még nincs recepted. Kattints ide, és add hozzá az elsőt!
          </button>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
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

            <aside className="h-fit rounded-2xl bg-white p-5 shadow lg:sticky lg:top-6">
              <h2 className="text-lg font-semibold text-stone-800">
                Bevásárlólista
              </h2>
              {selectedRecipes.length === 0 ? (
                <p className="mt-2 text-sm text-stone-500">
                  Jelölj ki recepteket, és itt összesítjük a hozzávalókat.
                </p>
              ) : (
                <ul className="mt-2 space-y-1 text-sm">
                  {selectedRecipes.map((recipe) => (
                    <li key={recipe.id}>• {recipe.name}</li>
                  ))}
                </ul>
              )}
            </aside>
          </div>
        )}
      </div>

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
          <div className="my-8 w-full max-w-3xl">
            <RecipeForm
              recipe={editingRecipe}
              onSaved={() => {
                setFormOpen(false);
                loadRecipes();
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
    </main>
  );
}

export default App;

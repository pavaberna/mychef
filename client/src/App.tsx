import { useEffect, useState } from "react";
import { RecipeForm } from "./RecipeForm";
import type { Recipe } from "./types";

function App() {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [showForm, setShowForm] = useState(false);

  function loadRecipes() {
    fetch("/api/recipes")
      .then((res) => res.json())
      .then(setRecipes);
  }

  useEffect(() => {
    loadRecipes();
  }, []);

  return (
    <main className="min-h-screen bg-stone-50 p-6">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6 flex items-center justify-between">
          <h1 className="text-3xl font-bold text-stone-800">MyChef</h1>
          {!showForm && (
            <button
              onClick={() => setShowForm(true)}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-white hover:bg-emerald-700"
            >
              + Új recept
            </button>
          )}
        </header>

        {showForm ? (
          <RecipeForm
            onSaved={() => {
              setShowForm(false);
              loadRecipes();
            }}
            onCancel={() => setShowForm(false)}
          />
        ) : recipes.length === 0 ? (
          <button
            onClick={() => setShowForm(true)}
            className="w-full rounded-2xl border-2 border-dashed border-stone-300 p-12 text-stone-500 hover:border-emerald-500 hover:text-emerald-600"
          >
            Még nincs recepted. Kattints ide, és add hozzá az elsőt!
          </button>
        ) : (
          <ul className="space-y-2">
            {recipes.map((recipe) => (
              <li key={recipe.id} className="rounded-xl bg-white p-4 shadow">
                {recipe.name} – {recipe.ingredients.length} hozzávaló
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}

export default App;

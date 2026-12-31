import { useEffect, useRef, useState } from "react";
import { ChefHat, Plus, ShoppingCart, X } from "lucide-react";
import {
  addCookedDate,
  addToMealPlan,
  fetchMealPlan,
  fetchRecipes,
  removeCookedDate,
  removeFromMealPlan,
  deleteRecipe,
  fetchShoppingList,
  errorMessage,
} from "./api";
import { AccountMenu } from "./AccountMenu";
import { AdminPage } from "./AdminPage";
import { ShoppingList } from "./ShoppingList";
import { ConfirmDialog } from "./ConfirmDialog";
import { RecipeCard } from "./RecipeCard";
import { RecipeForm } from "./RecipeForm";
import { HouseholdPage } from "./HouseholdPage";
import { MealPlanner } from "./MealPlanner";
import { Modal } from "./Modal";
import { SearchField } from "./SearchField";
import { ShoppingTrip } from "./ShoppingTrip";
import { useToday } from "./dates";
import { useChanges } from "./useChanges";
import { normalize } from "./text";
import type { MealPlanEntry, Recipe, ShoppingListData, User } from "./types";

type HouseholdData = {
  recipes: Recipe[];
  mealPlan: MealPlanEntry[];
  shoppingList: ShoppingListData;
};

async function fetchAll(): Promise<HouseholdData> {
  const [recipes, mealPlan, shoppingList] = await Promise.all([
    fetchRecipes(),
    fetchMealPlan(),
    fetchShoppingList(),
  ]);
  return { recipes, mealPlan, shoppingList };
}

function navClass(active: boolean) {
  return `-mb-px flex h-full items-center gap-2 border-b-2 text-sm font-medium transition-colors max-[359px]:text-xs ${
    active
      ? "border-emerald-700 text-stone-900"
      : "border-transparent text-stone-500 hover:text-stone-800"
  }`;
}

type Props = {
  user: User;
  pendingRequests: number;
  onRequestsChanged: () => void;
  onSignOut: () => Promise<void>;
};

function App({ user, pendingRequests, onRequestsChanged, onSignOut }: Props) {
  const [view, setView] = useState<
    "recipes" | "menu" | "shopping" | "household" | "admin"
  >("recipes");
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [search, setSearch] = useState("");
  const [planStart, setPlanStart] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [mealPlan, setMealPlan] = useState<MealPlanEntry[]>([]);
  const [recipeToDelete, setRecipeToDelete] = useState<Recipe | null>(null);
  const [shoppingList, setShoppingList] = useState<ShoppingListData>({
    items: [],
    removedCount: 0,
  });
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
    "loading",
  );
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const today = useToday();
  const togglingIds = useRef(new Set<number>());

  function showError(err: unknown) {
    setError(errorMessage(err));
  }

  const lastLoad = useRef(0);
  const shown = useRef({ recipes: 0, mealPlan: 0, shoppingList: 0 });

  function show(load: number, data: Partial<HouseholdData>) {
    const isNewer = (key: keyof HouseholdData) => {
      if (load < shown.current[key]) return false;
      shown.current[key] = load;
      return true;
    };
    if (data.recipes && isNewer("recipes")) setRecipes(data.recipes);
    if (data.mealPlan && isNewer("mealPlan")) setMealPlan(data.mealPlan);
    if (data.shoppingList && isNewer("shoppingList")) {
      setShoppingList(data.shoppingList);
    }
  }

  async function loadRecipes() {
    const load = ++lastLoad.current;
    show(load, { recipes: await fetchRecipes() });
  }

  async function loadMealPlan() {
    const load = ++lastLoad.current;
    show(load, { mealPlan: await fetchMealPlan() });
  }

  async function loadShoppingList() {
    const load = ++lastLoad.current;
    show(load, { shoppingList: await fetchShoppingList() });
  }

  async function loadAll() {
    const load = ++lastLoad.current;
    show(load, await fetchAll());
    setStatus("ready");
  }
  useChanges(loadAll);

  function openNewForm() {
    setEditingRecipe(null);
    setFormOpen(true);
  }

  function openEditForm(recipe: Recipe) {
    setEditingRecipe(recipe);
    setFormOpen(true);
  }

  useEffect(() => {
    const load = ++lastLoad.current;
    fetchAll().then(
      (data) => {
        show(load, data);
        setStatus("ready");
      },
      (err) => {
        setStatus((old) => (old === "ready" ? old : "failed"));
        setError(errorMessage(err));
      },
    );
  }, [attempt, today]);

  const selectedIds = mealPlan.map((entry) => entry.recipe_id);
  const visibleRecipes = recipes.filter((recipe) =>
    normalize(recipe.name).includes(normalize(search)),
  );

  async function toggleRecipe(id: number) {
    if (togglingIds.current.has(id)) return;
    togglingIds.current.add(id);
    try {
      if (selectedIds.includes(id)) {
        await removeFromMealPlan(id);
      } else {
        await addToMealPlan(id);
      }
      await Promise.all([loadMealPlan(), loadShoppingList()]);
    } catch (err) {
      showError(err);
    } finally {
      togglingIds.current.delete(id);
    }
  }

  async function changeCooked(change: () => Promise<void>) {
    try {
      await change();
      await loadRecipes();
    } catch (err) {
      showError(err);
    }
  }

  function handleDelete(recipe: Recipe) {
    setRecipeToDelete(recipe);
  }

  async function confirmDelete() {
    if (!recipeToDelete) return;

    try {
      await deleteRecipe(recipeToDelete.id);
    } catch (err) {
      showError(err);
    }
    setRecipeToDelete(null);
    await loadAll().catch(showError);
  }

  return (
    <div className="min-h-screen bg-stone-100 text-stone-800">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 px-4 sm:gap-x-3 sm:px-6">
          <h1 className="flex h-16 items-center gap-2 text-xl font-bold">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-700 text-white">
              <ChefHat className="h-5 w-5" />
            </span>
            <span>
              My<span className="text-emerald-700">Chef</span>
            </span>
          </h1>

          <nav className="order-last flex h-12 w-full gap-6 max-[389px]:gap-3 md:order-none md:ml-5 md:h-16 md:w-auto">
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
              {mealPlan.length > 0 && (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                  {mealPlan.length}
                </span>
              )}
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
            className="ml-auto flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 sm:px-4"
          >
            <Plus className="h-4 w-4 max-[359px]:hidden" />
            Új recept
          </button>
          <AccountMenu
            user={user}
            pendingRequests={pendingRequests}
            onOpenHousehold={() => setView("household")}
            onOpenAdmin={() => setView("admin")}
            onSignOut={() => onSignOut().catch(showError)}
          />
        </div>
      </header>

      <main className="mx-auto max-w-7xl p-4 sm:p-6 lg:py-8">
        {view === "admin" ? (
          <AdminPage
            onError={showError}
            onRequestsChanged={onRequestsChanged}
          />
        ) : view === "household" ? (
          <HouseholdPage user={user} onError={showError} />
        ) : status === "loading" ? (
          <p className="py-12 text-center text-stone-500">Betöltés...</p>
        ) : status === "failed" ? (
          <div className="py-12 text-center text-stone-500">
            <p>Az adatok betöltése nem sikerült.</p>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStatus("loading");
                setAttempt(attempt + 1);
              }}
              className="mt-3 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Újrapróbálás
            </button>
          </div>
        ) : view === "shopping" ? (
          <ShoppingTrip
            list={shoppingList}
            onChanged={loadShoppingList}
            onError={showError}
          />
        ) : view === "menu" ? (
          <MealPlanner
            recipes={recipes}
            mealPlan={mealPlan}
            start={planStart}
            onStartChange={setPlanStart}
            today={today}
            onChanged={loadAll}
            onError={showError}
          />
        ) : (
          <div className="grid items-start gap-8 lg:grid-cols-[1fr_380px]">
            <div>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-2xl font-bold text-stone-900">
                  Receptjeim{" "}
                  <span className="text-sm font-medium text-stone-400">
                    ({recipes.length})
                  </span>
                </h2>
                <SearchField value={search} onChange={setSearch} />
              </div>

              {recipes.length === 0 ? (
                <button
                  onClick={openNewForm}
                  className="w-full rounded-2xl border-2 border-dashed border-stone-300 p-12 text-stone-500 hover:border-emerald-500 hover:text-emerald-700"
                >
                  Még nincs recepted. Kattints ide, és add hozzá az elsőt!
                </button>
              ) : visibleRecipes.length === 0 ? (
                <div className="py-12 text-center text-stone-500">
                  <p>Nincs ilyen nevű recept.</p>
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="mt-3 font-semibold text-emerald-700 hover:underline"
                  >
                    Keresés törlése
                  </button>
                </div>
              ) : (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {visibleRecipes.map((recipe) => (
                    <RecipeCard
                      key={recipe.id}
                      recipe={recipe}
                      selected={selectedIds.includes(recipe.id)}
                      onToggle={() => toggleRecipe(recipe.id)}
                      onEdit={() => openEditForm(recipe)}
                      onDelete={() => handleDelete(recipe)}
                      onAddCooked={(date) =>
                        changeCooked(() => addCookedDate(recipe.id, date))
                      }
                      onRemoveCooked={(date) =>
                        changeCooked(() => removeCookedDate(recipe.id, date))
                      }
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="hidden lg:block">
              <ShoppingList
                list={shoppingList}
                onChanged={loadShoppingList}
                onError={showError}
              />
            </div>
          </div>
        )}
      </main>

      {view === "recipes" && (
        <button
          type="button"
          title="Bevásárlólista"
          onClick={() => setCartOpen(true)}
          className="fixed bottom-5 right-5 z-40 rounded-full bg-emerald-700 p-4 text-white shadow-lg hover:bg-emerald-800 lg:hidden"
        >
          <ShoppingCart className="h-6 w-6" />
          {shoppingList.items.length > 0 && (
            <span className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-white px-1.5 text-xs font-bold text-emerald-700 shadow">
              {shoppingList.items.length}
            </span>
          )}
        </button>
      )}

      {cartOpen && (
        <Modal
          label="Bevásárlólista"
          onClose={() => setCartOpen(false)}
          className="items-end"
          panelClassName="max-h-[85dvh] w-full overflow-y-auto overscroll-contain rounded-t-2xl bg-stone-100 p-3"
        >
          <div className="mb-2 flex justify-end">
            <button
              type="button"
              title="Bezárás"
              onClick={() => setCartOpen(false)}
              className="rounded-lg p-2.5 text-stone-500 hover:bg-stone-200"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <ShoppingList
            list={shoppingList}
            onChanged={loadShoppingList}
            onError={showError}
          />
        </Modal>
      )}

      {formOpen && (
        <RecipeForm
          recipe={editingRecipe}
          onSaved={() => {
            setFormOpen(false);
            loadAll().catch(showError);
          }}
          onCancel={() => setFormOpen(false)}
        />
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

      {error && (
        <div
          role="alert"
          className="fixed inset-x-4 bottom-4 z-60 mx-auto flex max-w-lg items-center gap-4 rounded-xl bg-red-700 px-4 py-3 text-sm text-white shadow-lg"
        >
          <span className="min-w-0 flex-1">{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="shrink-0 font-semibold hover:underline"
          >
            Bezárás
          </button>
        </div>
      )}
    </div>
  );
}

export default App;

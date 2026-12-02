import { useState, type DragEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { setMealPlanDate } from "./api";
import type { MealPlanEntry, Recipe } from "./types";

type Props = {
  recipes: Recipe[];
  mealPlan: MealPlanEntry[];
  onChanged: () => void;
};

function toDateString(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function getMonday(date: Date) {
  const monday = new Date(date);
  monday.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return monday;
}

function PlannedRecipe({
  recipe,
  stacked = false,
}: {
  recipe: Recipe;
  stacked?: boolean;
}) {
  return (
    <div
      draggable
      onDragStart={(e) =>
        e.dataTransfer.setData("text/plain", String(recipe.id))
      }
      className={`flex cursor-grab rounded-lg bg-white p-1.5 shadow-sm ring-1 ring-stone-200 active:cursor-grabbing ${
        stacked ? "flex-col items-center gap-1 text-center" : "items-center gap-2 pr-3"
      }`}
    >
      <img
        src={recipe.image_path ?? "/placeholder.png"}
        alt=""
        className={`shrink-0 rounded-md object-cover ${
          stacked ? "h-10 w-10" : "h-8 w-8"
        }`}
      />
      <span
        className={`text-stone-800 ${
          stacked ? "text-xs leading-snug break-words" : "text-sm"
        }`}
      >
        {recipe.name}
      </span>
    </div>
  );
}

export function MealPlanner({ recipes, mealPlan, onChanged }: Props) {
  const [weekStart, setWeekStart] = useState(() => getMonday(new Date()));
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(weekStart);
    day.setDate(weekStart.getDate() + index);
    return day;
  });
  const today = toDateString(new Date());

  function recipesOn(date: string | null) {
    return mealPlan
      .filter((entry) => entry.plan_date === date)
      .map((entry) => recipes.find((recipe) => recipe.id === entry.recipe_id))
      .filter((recipe) => recipe !== undefined);
  }

  function changeWeek(offset: number) {
    const next = new Date(weekStart);
    next.setDate(weekStart.getDate() + offset * 7);
    setWeekStart(next);
  }

  function handleDragOver(e: DragEvent, target: string) {
    e.preventDefault();
    setDropTarget(target);
  }

  async function handleDrop(e: DragEvent, date: string | null) {
    e.preventDefault();
    setDropTarget(null);
    const recipeId = Number(e.dataTransfer.getData("text/plain"));
    await setMealPlanDate(recipeId, date);
    onChanged();
  }

  const unplanned = recipesOn(null);
  const weekLabel = `${days[0].toLocaleDateString("hu-HU", {
    month: "long",
    day: "numeric",
  })} – ${days[6].toLocaleDateString("hu-HU", {
    month: "long",
    day: "numeric",
  })}`;

  return (
    <section className="space-y-4">
      <div
        onDragOver={(e) => handleDragOver(e, "unplanned")}
        onDragLeave={() => setDropTarget(null)}
        onDrop={(e) => handleDrop(e, null)}
        className={`rounded-2xl p-4 shadow transition-colors ${
          dropTarget === "unplanned"
            ? "bg-emerald-50 ring-2 ring-emerald-400"
            : "bg-white"
        }`}
      >
        <h2 className="font-semibold text-stone-800">Beosztásra vár</h2>
        {unplanned.length === 0 ? (
          <p className="mt-1 text-sm text-stone-500">
            Pipálj ki recepteket a Receptek fülön, aztán húzd őket a napokra.
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {unplanned.map((recipe) => (
              <PlannedRecipe key={recipe.id} recipe={recipe} />
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between">
        <button
          type="button"
          title="Előző hét"
          onClick={() => changeWeek(-1)}
          className="rounded-lg p-2 text-stone-600 hover:bg-stone-200"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <span className="font-medium text-stone-700">{weekLabel}</span>
        <button
          type="button"
          title="Következő hét"
          onClick={() => changeWeek(1)}
          className="rounded-lg p-2 text-stone-600 hover:bg-stone-200"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-2">
        {days.map((day) => {
          const date = toDateString(day);
          return (
            <div
              key={date}
              onDragOver={(e) => handleDragOver(e, date)}
              onDragLeave={() => setDropTarget(null)}
              onDrop={(e) => handleDrop(e, date)}
              className={`min-h-48 rounded-xl p-2 shadow-sm transition-colors ${
                dropTarget === date ? "bg-emerald-50" : "bg-white"
              } ${date === today ? "ring-2 ring-emerald-500" : ""}`}
            >
              <div className="mb-2 text-center">
                <div className="text-xs font-medium uppercase text-stone-500">
                  {day.toLocaleDateString("hu-HU", { weekday: "short" })}
                </div>
                <div className="text-sm text-stone-800">
                  {day.toLocaleDateString("hu-HU", {
                    month: "short",
                    day: "numeric",
                  })}
                </div>
              </div>
              <div className="space-y-2">
                {recipesOn(date).map((recipe) => (
                  <PlannedRecipe key={recipe.id} recipe={recipe} stacked />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

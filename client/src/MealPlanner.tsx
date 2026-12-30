import { useState, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { ChevronLeft, ChevronRight, GripVertical, Plus } from "lucide-react";
import { setMealPlanDate } from "./api";
import type { MealPlanEntry, Recipe } from "./types";

type Props = {
  recipes: Recipe[];
  mealPlan: MealPlanEntry[];
  onChanged: () => Promise<void>;
  onError: (error: unknown) => void;
};

function toDateString(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

const DAY_NAMES = [
  "vasárnap",
  "hétfő",
  "kedd",
  "szerda",
  "csütörtök",
  "péntek",
  "szombat",
];
const START_DAY_KEY = "mychef-week-start";

function getWeekStart(date: Date, startDay: number) {
  const start = new Date(date);
  start.setDate(date.getDate() - ((date.getDay() - startDay + 7) % 7));
  return start;
}

function RecipeChip({
  recipe,
  stacked = false,
  lifted = false,
}: {
  recipe: Recipe;
  stacked?: boolean;
  lifted?: boolean;
}) {
  return (
    <div
      className={`flex cursor-grab items-center gap-2 rounded-xl bg-white p-1.5 pr-3 ring-1 ring-stone-200 select-none ${
        lifted ? "shadow-lg" : "shadow-sm"
      } ${stacked ? "md:flex-col md:gap-1.5 md:pr-1.5 md:text-center" : ""}`}
    >
      {!stacked && <GripVertical className="h-4 w-4 shrink-0 text-stone-300" />}
      <img
        src={recipe.image_path ?? "/placeholder.png"}
        alt=""
        draggable={false}
        className={`h-8 w-8 shrink-0 rounded-lg object-cover ${
          stacked ? "md:h-14 md:w-full" : ""
        }`}
      />
      <span
        className={`text-sm font-semibold text-stone-800 ${
          stacked ? "md:text-xs md:leading-snug md:break-words" : ""
        }`}
      >
        {recipe.name}
      </span>
    </div>
  );
}

function DraggableRecipe({
  recipe,
  stacked = false,
}: {
  recipe: Recipe;
  stacked?: boolean;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: recipe.id,
  });

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`touch-manipulation ${isDragging ? "opacity-40" : ""}`}
    >
      <RecipeChip recipe={recipe} stacked={stacked} />
    </div>
  );
}

function DropZone({
  id,
  className,
  children,
}: {
  id: string;
  className: (isOver: boolean) => string;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <div ref={setNodeRef} className={className(isOver)}>
      {children}
    </div>
  );
}

type PendingMove = { recipeId: number; date: string | null };

export function MealPlanner({
  recipes,
  mealPlan,
  onChanged,
  onError,
}: Props) {
  const [startDay, setStartDay] = useState(() =>
    Number(localStorage.getItem(START_DAY_KEY) ?? 1),
  );
  const [weekStart, setWeekStart] = useState(() =>
    getWeekStart(new Date(), startDay),
  );

  function changeStartDay(day: number) {
    setStartDay(day);
    localStorage.setItem(START_DAY_KEY, String(day));
    setWeekStart(getWeekStart(new Date(), day));
  }
  const [activeId, setActiveId] = useState<number | null>(null);
  const [pending, setPending] = useState<PendingMove | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 5 },
    }),
  );

  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(weekStart);
    day.setDate(weekStart.getDate() + index);
    return day;
  });
  const today = toDateString(new Date());

  function planDateOf(entry: MealPlanEntry) {
    return pending?.recipeId === entry.recipe_id
      ? pending.date
      : entry.plan_date;
  }

  function recipesOn(date: string | null) {
    return mealPlan
      .filter((entry) => planDateOf(entry) === date)
      .map((entry) => recipes.find((recipe) => recipe.id === entry.recipe_id))
      .filter((recipe) => recipe !== undefined);
  }

  function changeWeek(offset: number) {
    const next = new Date(weekStart);
    next.setDate(weekStart.getDate() + offset * 7);
    setWeekStart(next);
  }

  function handleDragStart(event: DragStartEvent) {
    setActiveId(Number(event.active.id));
  }

  async function handleDragEnd(event: DragEndEvent) {
    setActiveId(null);
    if (!event.over) return;

    const recipeId = Number(event.active.id);
    const date = event.over.id === "unplanned" ? null : String(event.over.id);
    const entry = mealPlan.find((item) => item.recipe_id === recipeId);
    if (!entry || planDateOf(entry) === date) return;

    setPending({ recipeId, date });
    try {
      await setMealPlanDate(recipeId, date);
      await onChanged();
    } catch (err) {
      onError(err);
    } finally {
      // Hiba esetén a recept visszaugrik a mentett helyére.
      setPending(null);
    }
  }

  const activeRecipe = recipes.find((recipe) => recipe.id === activeId);

  const unplanned = recipesOn(null);
  const weekLabel = `${days[0].toLocaleDateString("hu-HU", {
    year: "numeric",
    month: "long",
    day: "numeric",
  })} – ${days[6].toLocaleDateString("hu-HU", {
    month: "long",
    day: "numeric",
  })}`;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <section className="space-y-6">
        <DropZone
          id="unplanned"
          className={(isOver) =>
            `rounded-2xl border-2 border-dashed p-5 transition-colors ${
              isOver
                ? "border-emerald-400 bg-emerald-50"
                : "border-stone-200 bg-white"
            }`
          }
        >
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-orange-500" />
            <h2 className="font-semibold text-stone-900">Beosztásra vár</h2>
            <span className="hidden text-xs text-stone-400 sm:inline">
              – Húzd a recepteket az alábbi napokra!
            </span>
            {unplanned.length > 0 && (
              <span className="ml-auto rounded-md bg-stone-100 px-2 py-0.5 text-xs text-stone-500">
                {unplanned.length} recept
              </span>
            )}
          </div>
          {unplanned.length === 0 ? (
            <p className="mt-2 text-sm text-stone-500">
              Pipálj ki recepteket a Receptjeim oldalon, aztán húzd őket a
              napokra.
            </p>
          ) : (
            <div className="mt-4 flex flex-wrap gap-3">
              {unplanned.map((recipe) => (
                <DraggableRecipe key={recipe.id} recipe={recipe} />
              ))}
            </div>
          )}
        </DropZone>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-5 py-4 shadow-sm ring-1 ring-stone-200">
          <div className="flex items-center gap-2">
            <button
              type="button"
              title="Előző hét"
              onClick={() => changeWeek(-1)}
              className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <span className="font-bold text-stone-900 sm:text-lg">
              {weekLabel}
            </span>
            <button
              type="button"
              title="Következő hét"
              onClick={() => changeWeek(1)}
              className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
          <label className="flex items-center gap-2 text-sm text-stone-500">
            A hét kezdőnapja:
            <select
              value={startDay}
              onChange={(e) => changeStartDay(Number(e.target.value))}
              className="rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-sm font-medium text-stone-800"
            >
              {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                <option key={day} value={day}>
                  {DAY_NAMES[day]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
          {days.map((day) => {
            const date = toDateString(day);
            const isToday = date === today;
            const dayRecipes = recipesOn(date);

            return (
              <DropZone
                key={date}
                id={date}
                className={(isOver) =>
                  `flex gap-3 rounded-2xl p-3 shadow-sm transition-colors md:block md:min-h-64 ${
                    isOver ? "bg-emerald-50" : "bg-white"
                  } ${
                    isToday
                      ? "ring-2 ring-emerald-600"
                      : "ring-1 ring-stone-200"
                  }`
                }
              >
                <div className="w-16 shrink-0 md:mb-3 md:w-auto md:border-b md:border-stone-100 md:pb-3 md:text-center">
                  <div
                    className={`text-xs font-semibold uppercase ${
                      isToday ? "text-emerald-700" : "text-stone-400"
                    }`}
                  >
                    {day.toLocaleDateString("hu-HU", { weekday: "short" })}
                  </div>
                  <div className="font-semibold text-stone-900">
                    {day.toLocaleDateString("hu-HU", {
                      month: "short",
                      day: "numeric",
                    })}
                  </div>
                  {isToday && (
                    <span className="mt-1 inline-block rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                      Ma
                    </span>
                  )}
                </div>
                {dayRecipes.length === 0 ? (
                  <div
                    className={`flex flex-1 items-center justify-center gap-1 rounded-xl border-2 border-dashed px-2 py-3 text-center text-xs md:min-h-36 md:flex-col ${
                      isToday
                        ? "border-emerald-200 bg-emerald-50/50 text-emerald-600"
                        : "border-stone-200 text-stone-400"
                    }`}
                  >
                    <Plus className="h-4 w-4" />
                    Húzz ide receptet
                  </div>
                ) : (
                  <div className="flex flex-1 flex-wrap content-start gap-2 md:block md:space-y-2">
                    {dayRecipes.map((recipe) => (
                      <DraggableRecipe
                        key={recipe.id}
                        recipe={recipe}
                        stacked
                      />
                    ))}
                  </div>
                )}
              </DropZone>
            );
          })}
        </div>
      </section>

      <DragOverlay>
        {activeRecipe && <RecipeChip recipe={activeRecipe} lifted />}
      </DragOverlay>
    </DndContext>
  );
}

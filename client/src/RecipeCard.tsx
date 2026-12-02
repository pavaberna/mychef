import { useState } from "react";
import type { Recipe } from "./types";
import { Check, Pencil, RotateCw, Trash2 } from "lucide-react";

type Props = {
  recipe: Recipe;
  selected: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

export function RecipeCard({
  recipe,
  selected,
  onToggle,
  onEdit,
  onDelete,
}: Props) {
  const [flipped, setFlipped] = useState(false);

  return (
    <div
      onClick={() => setFlipped(!flipped)}
      className="h-72 cursor-pointer select-none perspective-distant"
    >
      <div
        className={`relative h-full transition-transform duration-500 will-change-transform transform-3d ${
          flipped ? "rotate-y-180" : ""
        }`}
      >
        <div
          className="absolute inset-0 flex flex-col overflow-hidden rounded-2xl bg-white shadow backface-hidden"
        >
          <img
            src={recipe.image_path ?? "/placeholder.png"}
            alt={recipe.name}
            className="min-h-0 w-full flex-1 object-cover"
          />

          {selected && (
            <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white shadow">
              <Check className="h-3.5 w-3.5" />
              Kiválasztva
            </span>
          )}

          <span
            title="Kattints a hozzávalókért"
            className="absolute right-3 top-3 rounded-full bg-white/85 p-1.5 text-stone-600 shadow-sm"
          >
            <RotateCw className="h-4 w-4" />
          </span>

          <div className="px-4 py-3">
            <h3 className="truncate font-semibold text-stone-800">
              {recipe.name}
            </h3>
            <label
              onClick={(e) => e.stopPropagation()}
              title="Hozzáadja a menütervezőhöz és a bevásárlólistához"
              className="mt-2 inline-flex cursor-pointer items-center gap-2 text-sm text-stone-600"
            >
              <input
                type="checkbox"
                checked={selected}
                onChange={onToggle}
                className="h-5 w-5 cursor-pointer accent-emerald-600"
              />
              Ezt főzöm
            </label>
          </div>
        </div>

        <div className="absolute inset-0 overflow-y-auto rounded-2xl bg-white p-4 shadow backface-hidden rotate-y-180">
          <div className="flex items-center gap-1">
            <h3 className="min-w-0 font-semibold text-stone-800">
              {recipe.name}
            </h3>
            <div className="flex shrink-0">
              <button
                type="button"
                title="Recept szerkesztése"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit();
                }}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                title="Recept törlése"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete();
                }}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          <h4 className="mt-3 text-sm font-medium text-stone-500">
            Hozzávalók
          </h4>
          <ul className="mt-1 divide-y divide-stone-100 text-sm">
            {recipe.ingredients.map((ing, index) => (
              <li key={index} className="flex justify-between gap-3 py-1">
                <span className="text-stone-800">{ing.name}</span>
                {ing.quantity !== null && (
                  <span className="shrink-0 text-stone-500">
                    {ing.quantity.toLocaleString("hu-HU")} {ing.unit}
                  </span>
                )}
              </li>
            ))}
          </ul>

          {recipe.description && (
            <>
              <h4 className="mt-3 text-sm font-medium text-stone-500">
                Leírás
              </h4>
              <p className="mt-1 whitespace-pre-line text-sm text-stone-700">
                {recipe.description}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

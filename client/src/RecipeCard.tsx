import { useState } from "react";
import type { Recipe } from "./types";
import { Pencil, Trash2 } from "lucide-react";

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
      className="h-72 cursor-pointer perspective-distant"
    >
      <div
        className={`relative h-full transition-transform duration-500 transform-3d ${
          flipped ? "rotate-y-180" : ""
        }`}
      >
        <div
          className={`absolute inset-0 flex flex-col overflow-hidden rounded-2xl bg-white shadow backface-hidden ${
            selected ? "ring-4 ring-emerald-500" : ""
          }`}
        >
          <img
            src={recipe.image_path ?? "/placeholder.png"}
            alt={recipe.name}
            className="min-h-0 w-full flex-1 object-cover"
          />

          <div className="flex items-start justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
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

            <div className="flex shrink-0 flex-col gap-1">
              <button
                type="button"
                title="Recept szerkesztése"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit();
                }}
                className="rounded-lg p-1.5 text-blue-600 hover:bg-blue-50 hover:text-blue-700"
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
                className="rounded-lg p-1.5 text-stone-500 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="absolute inset-0 overflow-y-auto rounded-2xl bg-white p-4 shadow backface-hidden rotate-y-180">
          <h3 className="font-semibold text-stone-800">{recipe.name}</h3>

          <h4 className="mt-3 text-sm font-medium text-stone-500">
            Hozzávalók
          </h4>
          <ul className="mt-1 space-y-0.5 text-sm text-stone-700">
            {recipe.ingredients.map((ing, index) => (
              <li key={index}>
                {ing.quantity} {ing.unit} {ing.name}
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

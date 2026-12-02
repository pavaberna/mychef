import { useState } from "react";
import type { Recipe } from "./types";
import { Trash2 } from "lucide-react";

type Props = {
  recipe: Recipe;
  selected: boolean;
  onToggle: () => void;
  onDelete: () => void;
};

export function RecipeCard({ recipe, selected, onToggle, onDelete }: Props) {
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
          className={`absolute inset-0 overflow-hidden rounded-2xl bg-white shadow backface-hidden ${
            selected ? "ring-4 ring-emerald-500" : ""
          }`}
        >
          <img
            src={recipe.image_path ?? "/placeholder.png"}
            alt={recipe.name}
            className="h-52 w-full object-cover"
          />

          <div className="absolute right-2 top-2 flex gap-2">
            <button
              type="button"
              title="Recept törlése"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              className="rounded-full bg-white/90 p-2 text-stone-600 shadow hover:text-red-600"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 p-4">
            <h3 className="font-semibold text-stone-800">{recipe.name}</h3>
            <label
              onClick={(e) => e.stopPropagation()}
              title="Hozzáadja a menütervezőhöz és a bevásárlólistához"
              className="flex shrink-0 cursor-pointer items-center gap-2 text-sm text-stone-600"
            >
              Ezt főzöm
              <input
                type="checkbox"
                checked={selected}
                onChange={onToggle}
                className="h-5 w-5 cursor-pointer accent-emerald-600"
              />
            </label>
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

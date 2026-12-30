import { useState } from "react";
import { CookedDates } from "./CookedDates";
import { formatDate } from "./dates";
import type { Recipe } from "./types";
import {
  Check,
  ExternalLink,
  Pencil,
  Plus,
  RotateCw,
  Trash2,
} from "lucide-react";

type Props = {
  recipe: Recipe;
  selected: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddCooked: (date: string) => Promise<void>;
  onRemoveCooked: (date: string) => Promise<void>;
};

export function RecipeCard({
  recipe,
  selected,
  onToggle,
  onEdit,
  onDelete,
  onAddCooked,
  onRemoveCooked,
}: Props) {
  const [flipped, setFlipped] = useState(false);

  return (
    <div
      onClick={() => setFlipped(!flipped)}
      className="h-80 cursor-pointer select-none perspective-distant"
    >
      <div
        className={`relative h-full transition-transform duration-500 will-change-transform transform-3d ${
          flipped ? "rotate-y-180" : ""
        }`}
      >
        <div
          // A kártya épp nem látható oldala billentyűzettel se legyen elérhető.
          inert={flipped}
          className={`absolute inset-0 flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm backface-hidden ${
            selected ? "ring-2 ring-emerald-600" : "ring-1 ring-stone-200"
          }`}
        >
          <img
            src={recipe.image_path ?? "/placeholder.png"}
            alt={recipe.name}
            className="min-h-0 w-full flex-1 object-cover"
          />

          {selected && (
            <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2 py-1 text-xs font-semibold text-white shadow">
              <Check className="h-3.5 w-3.5" />
              Kiválasztva
            </span>
          )}

          <span
            title="Kattints a hozzávalókért"
            className="absolute right-3 top-3 rounded-full bg-white p-1.5 text-stone-600 shadow"
          >
            <RotateCw className="h-4 w-4" />
          </span>

          <div className="p-4">
            <h3 className="truncate font-semibold text-stone-900">
              {recipe.name}
            </h3>
            {/* A sor üresen is megmarad, hogy a kártyák egy vonalban legyenek. */}
            <p className="mt-0.5 h-4 truncate text-xs text-stone-400">
              {recipe.cooked_dates.length > 0 &&
                `Utoljára elkészítve: ${formatDate(recipe.cooked_dates[0])}`}
            </p>
            <button
              type="button"
              title="Hozzáadja a menütervezőhöz és a bevásárlólistához"
              onClick={(e) => {
                e.stopPropagation();
                onToggle();
              }}
              className={`mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-semibold transition-colors ${
                selected
                  ? "bg-emerald-700 text-white hover:bg-emerald-800"
                  : "bg-stone-100 text-stone-700 hover:bg-stone-200"
              }`}
            >
              {selected ? (
                <Check className="h-4 w-4" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Ezt főzöm
            </button>
          </div>
        </div>

        <div
          inert={!flipped}
          className="absolute inset-0 overflow-y-auto rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200 backface-hidden rotate-y-180"
        >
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
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 pointer-coarse:p-2.5"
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
                className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600 pointer-coarse:p-2.5"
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

          {(recipe.description || recipe.source_url) && (
            <h4 className="mt-3 text-sm font-medium text-stone-500">Leírás</h4>
          )}

          {recipe.source_url && (
            <a
              href={recipe.source_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="mt-1 block overflow-hidden rounded-xl ring-1 ring-stone-200 transition-colors hover:bg-stone-50"
            >
              {recipe.preview_image && (
                <img
                  src={recipe.preview_image}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-28 w-full object-cover"
                />
              )}
              <div className="p-2.5">
                <p className="line-clamp-2 text-sm font-medium text-stone-800">
                  {recipe.preview_title ?? recipe.source_url}
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-stone-500">
                  {new URL(recipe.source_url).hostname.replace(/^www\./, "")}
                  <ExternalLink className="h-3 w-3" />
                </p>
              </div>
            </a>
          )}

          {recipe.description && (
            <p className="mt-2 whitespace-pre-line text-sm text-stone-700">
              {recipe.description}
            </p>
          )}

          <CookedDates
            dates={recipe.cooked_dates}
            onAdd={onAddCooked}
            onRemove={onRemoveCooked}
          />
        </div>
      </div>
    </div>
  );
}

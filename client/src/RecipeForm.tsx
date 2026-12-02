import { useEffect, useState, type SubmitEvent } from "react";
import { createRecipe, fetchIngredients, updateRecipe } from "./api";
import type { CatalogIngredient, Recipe } from "./types";
import { X } from "lucide-react";

const UNITS = [
  "g",
  "dkg",
  "kg",
  "ml",
  "dl",
  "l",
  "db",
  "ek",
  "tk",
  "mk",
  "csomag",
];

type Row = { name: string; quantity: string; unit: string };

const emptyRow = (): Row => ({ name: "", quantity: "", unit: "" });

type Props = {
  recipe: Recipe | null;
  onSaved: () => void;
  onCancel: () => void;
};

export function RecipeForm({ recipe, onSaved, onCancel }: Props) {
  const [name, setName] = useState(recipe?.name ?? "");
  const [description, setDescription] = useState(recipe?.description ?? "");
  const [rows, setRows] = useState<Row[]>(
    recipe && recipe.ingredients.length > 0
      ? recipe.ingredients.map((ing) => ({
          name: ing.name,
          quantity: ing.quantity === null ? "" : String(ing.quantity),
          unit: ing.unit ?? "",
        }))
      : [emptyRow(), emptyRow(), emptyRow()],
  );
  const [error, setError] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<CatalogIngredient[]>([]);
  const [image, setImage] = useState<File | null>(null);

  useEffect(() => {
    fetchIngredients().then(setCatalog);
  }, []);

  function updateRow(index: number, field: keyof Row, value: string) {
    setRows(
      rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  }

  function addRow() {
    setRows([...rows, emptyRow()]);
  }

  function removeRow(index: number) {
    setRows(rows.filter((_, i) => i !== index));
  }

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    setError(null);

    try {
      const input = {
        name,
        description,
        ingredients: rows.map((row) => ({
          name: row.name,
          quantity: row.quantity === "" ? null : Number(row.quantity),
          unit: row.unit || null,
        })),
      };

      if (recipe) {
        await updateRecipe(recipe.id, input, image);
      } else {
        await createRecipe(input, image);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ismeretlen hiba");
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6 rounded-2xl bg-white p-6 shadow"
    >
      <h2 className="text-xl font-semibold">
        {recipe ? "Recept szerkesztése" : "Új recept"}
      </h2>

      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Recept neve, pl. Palacsinta"
        required
        className="w-full rounded-lg border border-stone-300 px-3 py-2"
      />

      <label className="block">
        <span className="text-sm text-stone-600">Kép (opcionális)</span>
        <input
          type="file"
          accept="image/*"
          onChange={(e) => setImage(e.target.files?.[0] ?? null)}
          className="mt-1 block w-full text-sm"
        />
        {recipe?.image_path && (
          <span className="mt-1 block text-xs text-stone-500">
            Ha nem választasz újat, a jelenlegi kép marad.
          </span>
        )}
      </label>

      <div className="space-y-2">
        <h3 className="font-medium text-stone-700">Hozzávalók</h3>

        {rows.map((row, index) => (
          <div key={index} className="flex gap-2">
            <input
              value={row.name}
              onChange={(e) => updateRow(index, "name", e.target.value)}
              placeholder="Megnevezés"
              className="flex-1 rounded-lg border border-stone-300 px-3 py-2"
              list="ingredient-options"
            />
            <input
              type="number"
              min="0"
              step="any"
              value={row.quantity}
              onChange={(e) => updateRow(index, "quantity", e.target.value)}
              placeholder="Mennyiség"
              className="w-28 rounded-lg border border-stone-300 px-3 py-2"
            />
            <select
              value={row.unit}
              onChange={(e) => updateRow(index, "unit", e.target.value)}
              className="w-24 rounded-lg border border-stone-300 px-3 py-2"
            >
              <option value="">–</option>
              {UNITS.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => removeRow(index)}
              disabled={rows.length === 1}
              className="px-2 text-stone-400 hover:text-red-600 disabled:opacity-30"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        ))}

        <datalist id="ingredient-options">
          {catalog.map((item) => (
            <option key={item.id} value={item.name} />
          ))}
        </datalist>

        <button
          type="button"
          onClick={addRow}
          className="text-emerald-700 hover:underline"
        >
          + Új sor
        </button>
      </div>

      <label className="block">
        <span className="text-sm text-stone-600">
          Leírás, megjegyzés (opcionális)
        </span>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={4}
          className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"
        />
      </label>

      {error && <p className="text-red-600">{error}</p>}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg px-4 py-2 text-stone-600 hover:bg-stone-100"
        >
          Mégse
        </button>
        <button
          type="submit"
          className="rounded-lg bg-emerald-600 px-4 py-2 text-white hover:bg-emerald-700"
        >
          Mentés
        </button>
      </div>
    </form>
  );
}

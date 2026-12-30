import { useEffect, useState, type SubmitEvent } from "react";
import {
  createRecipe,
  errorMessage,
  fetchIngredients,
  updateRecipe,
  useUnits,
} from "./api";
import { type CatalogIngredient, type Recipe } from "./types";
import { ImagePlus, Trash2, X } from "lucide-react";
import { ConfirmDialog } from "./ConfirmDialog";
import { Modal } from "./Modal";
import { QuantityInput } from "./QuantityInput";
import { formatQuantity, parseQuantity } from "./text";
import { UnitSelect } from "./UnitSelect";

const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/avif,image/gif";
const MAX_IMAGE_SIZE = 25 * 1024 * 1024;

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
  const [sourceUrl, setSourceUrl] = useState(recipe?.source_url ?? "");
  const [rows, setRows] = useState<Row[]>(
    recipe && recipe.ingredients.length > 0
      ? recipe.ingredients.map((ing) => ({
          name: ing.name,
          quantity: formatQuantity(ing.quantity),
          unit: ing.unit ?? "",
        }))
      : [emptyRow(), emptyRow(), emptyRow()],
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [catalog, setCatalog] = useState<CatalogIngredient[]>([]);
  const [image, setImage] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const currentImage = removeImage ? null : (recipe?.image_path ?? null);
  const unitList = useUnits();
  const [confirmClose, setConfirmClose] = useState(false);
  const content = JSON.stringify([name, description, sourceUrl, rows]);
  const [savedContent] = useState(content);
  const changed = content !== savedContent || image !== null || removeImage;

  function requestClose() {
    if (saving) return;
    if (changed) setConfirmClose(true);
    else onCancel();
  }

  useEffect(() => {
    // Csak a gépelés közbeni ajánlásokhoz kell, nélküle is menthető a recept.
    fetchIngredients().then(setCatalog, console.error);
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
    if (saving) return;
    setError(null);
    setSaving(true);

    try {
      const input = {
        name,
        description,
        sourceUrl,
        ingredients: rows.map((row) => ({
          name: row.name,
          quantity: parseQuantity(row.quantity),
          unit: row.unit || null,
        })),
      };

      if (recipe) {
        await updateRecipe(recipe.id, input, image, removeImage);
      } else {
        await createRecipe(input, image);
      }
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  }

  function chooseImage(file: File | null) {
    if (!file) return;
    if (file.size > MAX_IMAGE_SIZE) {
      setError("A kép legfeljebb 25 MB lehet");
      return;
    }
    setError(null);
    setImage(file);
    setRemoveImage(false);
  }

  return (
    <Modal
      label={recipe ? "Recept szerkesztése" : "Új recept"}
      onClose={requestClose}
      closeOnBackdrop={false}
      className="items-start justify-center overflow-y-auto p-4"
      panelClassName="my-8 w-full max-w-3xl"
    >
      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-2xl bg-white p-6 shadow-xl"
      >
        <h2 className="text-xl font-semibold">
          {recipe ? "Recept szerkesztése" : "Új recept"}
        </h2>

        <label className="block">
          <span className="text-sm text-stone-600">Recept neve</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="pl. Palacsinta"
            required
            className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"
          />
        </label>

        <div>
          <span className="text-sm text-stone-600">Kép (opcionális)</span>
          <label className="mt-1 flex cursor-pointer items-center gap-4 rounded-xl border-2 border-dashed border-stone-300 p-4 transition-colors hover:border-emerald-500 hover:bg-emerald-50">
            {currentImage && !image ? (
              <img
                src={currentImage}
                alt=""
                className="h-14 w-14 shrink-0 rounded-lg object-cover"
              />
            ) : (
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-stone-500">
                <ImagePlus className="h-6 w-6" />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium text-stone-700">
                {image
                  ? image.name
                  : currentImage
                    ? "Másik kép választása"
                    : "Kép tallózása"}
              </span>
              <span className="block text-xs text-stone-500">
                {currentImage && !image
                  ? "Ha nem választasz újat, a jelenlegi kép marad."
                  : "JPG, PNG, WEBP, AVIF vagy GIF, legfeljebb 25 MB"}
              </span>
            </span>
            {(image || currentImage) && (
              <button
                type="button"
                title={image ? "Kiválasztás visszavonása" : "Kép törlése"}
                onClick={(e) => {
                  e.preventDefault();
                  if (image) {
                    setImage(null);
                  } else {
                    setRemoveImage(true);
                  }
                }}
                className="shrink-0 rounded-lg p-2 text-stone-400 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-5 w-5" />
              </button>
            )}
            <input
              type="file"
              accept={IMAGE_ACCEPT}
              onChange={(e) => {
                chooseImage(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
              className="hidden"
            />
          </label>
        </div>

        <div className="space-y-2">
          <h3 className="font-medium text-stone-700">Hozzávalók</h3>

          {rows.map((row, index) => (
            <div
              key={index}
              // Mobilon a név külön sorba kerül, hogy elférjen.
              className="flex flex-wrap gap-2 pb-2 sm:flex-nowrap sm:pb-0"
            >
              <input
                value={row.name}
                onChange={(e) => updateRow(index, "name", e.target.value)}
                placeholder="Megnevezés"
                className="w-full min-w-0 rounded-lg border border-stone-300 px-3 py-2 sm:w-auto sm:flex-1"
                list="ingredient-options"
              />
              <QuantityInput
                value={row.quantity}
                onChange={(value) => updateRow(index, "quantity", value)}
                placeholder="Mennyiség"
                className="min-w-0 flex-1 rounded-lg border border-stone-300 px-3 py-2 sm:w-32 sm:flex-none"
              />
              <UnitSelect
                value={row.unit}
                unitList={unitList}
                onChange={(unit) => updateRow(index, "unit", unit)}
                className="min-w-0 flex-1 rounded-lg border border-stone-300 px-3 py-2 sm:w-32 sm:flex-none"
              />
              <button
                type="button"
                title="Sor törlése"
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
            Recept linkje (opcionális)
          </span>
          <input
            type="url"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://streetkitchen.hu/..."
            className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"
          />
        </label>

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
            onClick={requestClose}
            className="rounded-lg px-4 py-2 text-stone-600 hover:bg-stone-100"
          >
            Mégse
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {saving ? "Mentés..." : "Mentés"}
          </button>
        </div>
      </form>

      {confirmClose && (
        <ConfirmDialog
          title="Mentés nélkül bezárod?"
          message="A beírt módosítások elvesznek."
          confirmLabel="Bezárás mentés nélkül"
          onConfirm={onCancel}
          onCancel={() => setConfirmClose(false)}
        />
      )}
    </Modal>
  );
}

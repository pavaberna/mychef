import { useState, type SubmitEvent } from "react";
import { Check, GripVertical, X } from "lucide-react";
import {
  addCustomItem,
  deleteCustomItem,
  removeShoppingItem,
  restoreShoppingItems,
  saveShoppingOrder,
  updateShoppingQuantity,
} from "./api";
import {
  UNITS,
  itemKey,
  type ShoppingItem,
  type ShoppingListData,
} from "./types";

const emptyImage = new Image();
emptyImage.src =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const MASS_UNITS = ["g", "dkg", "kg"];
const VOLUME_UNITS = ["ml", "dl", "l"];

function unitOptions(item: ShoppingItem) {
  if (item.type === "custom") return ["", ...UNITS];
  if (MASS_UNITS.includes(item.unit ?? "")) return MASS_UNITS;
  if (VOLUME_UNITS.includes(item.unit ?? "")) return VOLUME_UNITS;
  return [item.unit ?? ""];
}

type Editing = { item: ShoppingItem; quantity: string; unit: string };

type Props = {
  list: ShoppingListData;
  onChanged: () => Promise<void>;
};

export function ShoppingList({ list, onChanged }: Props) {
  const [newItem, setNewItem] = useState("");
  const [newQuantity, setNewQuantity] = useState("");
  const [newUnit, setNewUnit] = useState("");
  const [draft, setDraft] = useState<ShoppingItem[] | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);

  async function handleRemove(item: ShoppingItem) {
    if (item.type === "ingredient") {
      await removeShoppingItem(item.id);
    } else {
      await deleteCustomItem(item.id);
    }
    onChanged();
  }

  async function handleRestore() {
    await restoreShoppingItems();
    onChanged();
  }

  async function handleAdd(e: SubmitEvent) {
    e.preventDefault();
    if (!newItem.trim()) return;

    await addCustomItem(
      newItem,
      newQuantity === "" ? null : Number(newQuantity),
      newUnit || null,
    );
    setNewItem("");
    setNewQuantity("");
    setNewUnit("");
    onChanged();
  }

  function startEdit(item: ShoppingItem) {
    setEditing({
      item,
      quantity: item.quantity === null ? "" : String(item.quantity),
      unit: item.unit ?? "",
    });
  }

  async function saveEdit(e: SubmitEvent) {
    e.preventDefault();
    if (editing === null) return;

    const quantity = editing.quantity === "" ? null : Number(editing.quantity);
    if (editing.item.type === "ingredient" && quantity === null) return;

    await updateShoppingQuantity(editing.item, quantity, editing.unit || null);
    await onChanged();
    setEditing(null);
  }

  function handleDragStart(index: number) {
    setDraft(list.items);
    setDragIndex(index);
  }

  function handleDragOver(index: number) {
    if (draft === null || dragIndex === null || dragIndex === index) return;

    const reordered = [...draft];
    const [moved] = reordered.splice(dragIndex, 1);
    reordered.splice(index, 0, moved);
    setDraft(reordered);
    setDragIndex(index);
  }

  async function handleDragEnd() {
    if (draft === null) return;

    setDragIndex(null);
    await saveShoppingOrder(draft);
    await onChanged();
    setDraft(null);
  }

  const items = draft ?? list.items;
  const isEmpty = items.length === 0;

  return (
    <aside className="h-fit rounded-2xl bg-white p-5 shadow lg:sticky lg:top-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-stone-800">Bevásárlólista</h2>
        {!isEmpty && (
          <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600">
            {items.length} tétel
          </span>
        )}
      </div>

      {isEmpty && (
        <p className="mt-2 text-sm text-stone-500">
          Pipáld ki, mit főzöl, és itt összesítjük a hozzávalókat.
        </p>
      )}

      <ul className="mt-3 divide-y divide-stone-100 text-sm">
        {items.map((item, index) => {
          const isEditing =
            editing !== null && itemKey(editing.item) === itemKey(item);
          const canEdit = item.type === "custom" || item.quantity !== null;

          return (
            <li
              key={itemKey(item)}
              draggable={editing === null}
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", "");
                e.dataTransfer.setDragImage(emptyImage, 0, 0);
                handleDragStart(index);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                handleDragOver(index);
              }}
              onDragEnd={handleDragEnd}
              className={`group flex cursor-grab items-center gap-2 rounded-md px-1 py-1.5 transition-colors hover:bg-stone-50 active:cursor-grabbing ${
                dragIndex === index
                  ? "relative z-10 bg-white shadow-lg ring-1 ring-stone-200"
                  : ""
              }`}
            >
              <GripVertical className="h-4 w-4 shrink-0 text-stone-300 group-hover:text-stone-500" />
              <span className="min-w-0 flex-1 text-stone-800">{item.name}</span>

              {isEditing ? (
                <form onSubmit={saveEdit} className="flex items-center gap-1">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    autoFocus
                    value={editing.quantity}
                    onChange={(e) =>
                      setEditing({ ...editing, quantity: e.target.value })
                    }
                    onKeyDown={(e) => e.key === "Escape" && setEditing(null)}
                    className="w-16 rounded-md border border-stone-300 px-1.5 py-0.5 text-sm"
                  />
                  <select
                    value={editing.unit}
                    onChange={(e) =>
                      setEditing({ ...editing, unit: e.target.value })
                    }
                    className="rounded-md border border-stone-300 px-1 py-0.5 text-sm"
                  >
                    {unitOptions(item).map((unit) => (
                      <option key={unit} value={unit}>
                        {unit || "–"}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    title="Mentés"
                    className="rounded p-1 text-emerald-600 hover:bg-emerald-50"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                </form>
              ) : (
                canEdit && (
                  <button
                    type="button"
                    title="Mennyiség módosítása"
                    onClick={() => startEdit(item)}
                    className="rounded px-1 text-stone-500 hover:bg-stone-100 hover:text-stone-800"
                  >
                    {item.quantity === null ? (
                      <span className="text-stone-300 opacity-0 group-hover:opacity-100">
                        mennyiség
                      </span>
                    ) : (
                      `${item.quantity.toLocaleString("hu-HU")} ${item.unit ?? ""}`
                    )}
                  </button>
                )
              )}

              {!isEditing && (
                <button
                  type="button"
                  title="Levétel a listáról"
                  onClick={() => handleRemove(item)}
                  className="rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {list.removedCount > 0 && (
        <button
          type="button"
          onClick={handleRestore}
          className="mt-2 text-xs text-stone-500 hover:text-emerald-700 hover:underline"
        >
          {list.removedCount} tétel elrejtve – visszaállítás
        </button>
      )}

      <form onSubmit={handleAdd} className="mt-4 flex gap-2">
        <input
          value={newItem}
          onChange={(e) => setNewItem(e.target.value)}
          placeholder="Saját tétel"
          className="min-w-0 flex-1 rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
        />
        <input
          type="number"
          min="0"
          step="any"
          value={newQuantity}
          onChange={(e) => setNewQuantity(e.target.value)}
          placeholder="Menny."
          className="w-20 rounded-lg border border-stone-300 px-2 py-1.5 text-sm"
        />
        <select
          value={newUnit}
          onChange={(e) => setNewUnit(e.target.value)}
          className="w-18 rounded-lg border border-stone-300 px-1.5 py-1.5 text-sm"
        >
          <option value="">–</option>
          {UNITS.map((unit) => (
            <option key={unit} value={unit}>
              {unit}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm text-white hover:bg-emerald-700"
        >
          Hozzáad
        </button>
      </form>
    </aside>
  );
}

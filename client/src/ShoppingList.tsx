import { useState, type SubmitEvent } from "react";
import { GripVertical, X } from "lucide-react";
import {
  addCustomItem,
  deleteCustomItem,
  removeShoppingItem,
  restoreShoppingItems,
  saveShoppingOrder,
} from "./api";
import type { ShoppingItem, ShoppingListData } from "./types";

const emptyImage = new Image();
emptyImage.src =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

type Props = {
  list: ShoppingListData;
  onChanged: () => Promise<void>;
};

export function ShoppingList({ list, onChanged }: Props) {
  const [newItem, setNewItem] = useState("");
  const [draft, setDraft] = useState<ShoppingItem[] | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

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

    await addCustomItem(newItem);
    setNewItem("");
    onChanged();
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
      <h2 className="text-lg font-semibold text-stone-800">Bevásárlólista</h2>

      {isEmpty && (
        <p className="mt-2 text-sm text-stone-500">
          Pipáld ki, mit főzöl, és itt összesítjük a hozzávalókat.
        </p>
      )}

      <ul className="mt-3 divide-y divide-stone-100 text-sm">
        {items.map((item, index) => (
          <li
            key={`${item.type}-${item.id}-${item.unit}`}
            draggable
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
            <span className="flex-1 text-stone-800">{item.name}</span>
            {item.quantity !== null && (
              <span className="text-stone-500">
                {item.quantity.toLocaleString("hu-HU")} {item.unit}
              </span>
            )}
            <button
              type="button"
              title="Levétel a listáról"
              onClick={() => handleRemove(item)}
              className="rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
            >
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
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
          placeholder="Saját tétel, pl. szalvéta"
          className="min-w-0 flex-1 rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
        />
        <button
          type="submit"
          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm text-white hover:bg-emerald-700"
        >
          Hozzáad
        </button>
      </form>
    </aside>
  );
}

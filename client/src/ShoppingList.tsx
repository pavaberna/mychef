import { useState, type ReactNode, type SubmitEvent } from "react";
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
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

const MASS_UNITS = ["g", "dkg", "kg"];
const VOLUME_UNITS = ["ml", "dl", "l"];

function unitOptions(item: ShoppingItem) {
  if (item.type === "custom") return ["", ...UNITS];
  if (MASS_UNITS.includes(item.unit ?? "")) return MASS_UNITS;
  if (VOLUME_UNITS.includes(item.unit ?? "")) return VOLUME_UNITS;
  return [item.unit ?? ""];
}

type Editing = { item: ShoppingItem; quantity: string; unit: string };

function SortableRow({
  id,
  disabled,
  children,
}: {
  id: string;
  disabled: boolean;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      className={`group flex cursor-grab touch-manipulation items-center gap-2 rounded-md px-1 py-2.5 hover:bg-stone-50 active:cursor-grabbing ${
        isDragging
          ? "relative z-10 bg-white shadow-lg ring-1 ring-stone-200"
          : ""
      }`}
    >
      {children}
    </li>
  );
}

type Props = {
  list: ShoppingListData;
  onChanged: () => Promise<void>;
};

export function ShoppingList({ list, onChanged }: Props) {
  const [newItem, setNewItem] = useState("");
  const [newQuantity, setNewQuantity] = useState("");
  const [newUnit, setNewUnit] = useState("");
  const [draft, setDraft] = useState<ShoppingItem[] | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 5 },
    }),
  );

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

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = list.items.findIndex(
      (item) => itemKey(item) === active.id,
    );
    const newIndex = list.items.findIndex((item) => itemKey(item) === over.id);
    const reordered = arrayMove(list.items, oldIndex, newIndex);

    setDraft(reordered);
    await saveShoppingOrder(reordered);
    await onChanged();
    setDraft(null);
  }

  const items = draft ?? list.items;
  const isEmpty = items.length === 0;

  return (
    <aside className="h-fit rounded-2xl bg-white p-6 shadow-sm ring-1 ring-stone-200 lg:sticky lg:top-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-stone-900">Bevásárlólista</h2>
          <p className="text-xs text-stone-400">
            Kiválasztott receptek alapján
          </p>
        </div>
        {!isEmpty && (
          <span className="shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
            {items.length} tétel
          </span>
        )}
      </div>

      {isEmpty && (
        <p className="mt-4 text-sm text-stone-500">
          Pipáld ki, mit főzöl, és itt összesítjük a hozzávalókat.
        </p>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={items.map(itemKey)}
          strategy={verticalListSortingStrategy}
        >
          <ul className="mt-4 divide-y divide-stone-100 text-sm">
            {items.map((item) => {
              const isEditing =
                editing !== null && itemKey(editing.item) === itemKey(item);
              const canEdit = item.type === "custom" || item.quantity !== null;

              return (
                <SortableRow
                  key={itemKey(item)}
                  id={itemKey(item)}
                  disabled={editing !== null}
                >
                  <GripVertical className="h-4 w-4 shrink-0 text-stone-300 group-hover:text-stone-500" />
                  <span className="min-w-0 flex-1 text-stone-800">
                    {item.name}
                  </span>

                  {isEditing ? (
                    <form
                      onSubmit={saveEdit}
                      className="flex items-center gap-1"
                    >
                      <input
                        type="number"
                        min="0"
                        step="any"
                        autoFocus
                        value={editing.quantity}
                        onChange={(e) =>
                          setEditing({ ...editing, quantity: e.target.value })
                        }
                        onKeyDown={(e) =>
                          e.key === "Escape" && setEditing(null)
                        }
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
                        className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                          item.quantity === null
                            ? "text-stone-300 hover:bg-stone-100"
                            : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                        }`}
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
                      className="rounded p-1 text-stone-300 hover:bg-red-50 hover:text-red-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </SortableRow>
              );
            })}
          </ul>
        </SortableContext>
      </DndContext>

      {list.removedCount > 0 && (
        <div className="mt-2 flex items-center justify-between border-t border-stone-100 pt-3 text-xs">
          <span className="text-stone-400">
            {list.removedCount} tétel elrejtve
          </span>
          <button
            type="button"
            onClick={handleRestore}
            className="font-semibold text-emerald-700 hover:underline"
          >
            visszaállítás
          </button>
        </div>
      )}

      <form
        onSubmit={handleAdd}
        className="mt-4 space-y-2 border-t border-stone-100 pt-4"
      >
        <input
          value={newItem}
          onChange={(e) => setNewItem(e.target.value)}
          placeholder="Saját tétel..."
          className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm"
        />
        <div className="flex gap-2">
          <input
            type="number"
            min="0"
            step="any"
            value={newQuantity}
            onChange={(e) => setNewQuantity(e.target.value)}
            placeholder="Menny."
            className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm"
          />
          <select
            value={newUnit}
            onChange={(e) => setNewUnit(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-stone-50 px-2 py-2 text-sm"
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
            className="flex-1 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            Hozzáad
          </button>
        </div>
      </form>
    </aside>
  );
}

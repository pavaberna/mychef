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
  useUnits,
} from "./api";
import { itemKey, type ShoppingItem, type ShoppingListData } from "./types";
import { QuantityInput } from "./QuantityInput";
import { formatQuantity, parseQuantity } from "./text";
import { UnitSelect } from "./UnitSelect";

const MASS_UNITS = ["g", "dkg", "kg"];
const VOLUME_UNITS = ["ml", "dl", "l"];

function unitOptions(item: ShoppingItem, units: string[]) {
  if (item.type === "custom") return ["", ...units];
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
      // Szerkesztés közben a sor nem húzható, de a benne lévő mezők nem letiltottak.
      {...(disabled ? {} : attributes)}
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
  onError: (error: unknown) => void;
};

export function ShoppingList({ list, onChanged, onError }: Props) {
  const [newItem, setNewItem] = useState("");
  const [newQuantity, setNewQuantity] = useState("");
  const [newUnit, setNewUnit] = useState("");
  const [draft, setDraft] = useState<ShoppingItem[] | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [busy, setBusy] = useState(false);
  const unitList = useUnits();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 5 },
    }),
  );

  // Lefuttatja a módosítást, majd frissíti a listát. Egyszerre csak egy futhat.
  // Igazat ad vissza, ha sikerült.
  async function run(change: () => Promise<void>) {
    if (busy) return false;
    setBusy(true);
    try {
      await change();
      await onChanged();
      return true;
    } catch (err) {
      onError(err);
      return false;
    } finally {
      setBusy(false);
    }
  }

  function handleRemove(item: ShoppingItem) {
    return run(() =>
      item.type === "ingredient"
        ? removeShoppingItem(item.id)
        : deleteCustomItem(item.id),
    );
  }

  function handleRestore() {
    return run(restoreShoppingItems);
  }

  async function handleAdd(e: SubmitEvent) {
    e.preventDefault();
    if (!newItem.trim()) return;

    const added = await run(() =>
      addCustomItem(newItem, parseQuantity(newQuantity), newUnit || null),
    );
    if (!added) return;
    setNewItem("");
    setNewQuantity("");
    setNewUnit("");
  }

  function startEdit(item: ShoppingItem) {
    setEditing({
      item,
      quantity: formatQuantity(item.quantity),
      unit: item.unit ?? "",
    });
  }

  async function saveEdit(e: SubmitEvent) {
    e.preventDefault();
    if (editing === null) return;

    const quantity = parseQuantity(editing.quantity);
    if (editing.item.type === "ingredient" && quantity === null) return;

    const saved = await run(() =>
      updateShoppingQuantity(editing.item, quantity, editing.unit || null),
    );
    if (saved) setEditing(null);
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
    await run(() => saveShoppingOrder(reordered));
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
                  disabled={editing !== null || busy}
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
                      <QuantityInput
                        autoFocus
                        value={editing.quantity}
                        onChange={(quantity) =>
                          setEditing({ ...editing, quantity })
                        }
                        onKeyDown={(e) => {
                          if (e.key !== "Escape") return;
                          // Csak a szerkesztést zárja be, a listát ne.
                          e.preventDefault();
                          setEditing(null);
                        }}
                        className="w-16 rounded-md border border-stone-300 px-1.5 py-0.5 text-sm"
                      />
                      <select
                        value={editing.unit}
                        onChange={(e) =>
                          setEditing({ ...editing, unit: e.target.value })
                        }
                        className="rounded-md border border-stone-300 px-1 py-0.5 text-sm"
                      >
                        {unitOptions(item, unitList.units).map((unit) => (
                          <option key={unit} value={unit}>
                            {unit || "–"}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        title="Mentés"
                        className="rounded p-1 text-emerald-600 hover:bg-emerald-50 pointer-coarse:p-2.5"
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
                        className={`rounded-md px-2 py-0.5 text-xs font-medium pointer-coarse:py-2 ${
                          item.quantity === null
                            ? "text-stone-300 hover:bg-stone-100"
                            : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                        }`}
                      >
                        {item.quantity === null ? (
                          <span className="text-stone-300 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:text-stone-400 pointer-coarse:opacity-100">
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
                      className="rounded p-1 text-stone-300 hover:bg-red-50 hover:text-red-600 pointer-coarse:p-2.5 pointer-coarse:text-stone-400"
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
            className="font-semibold text-emerald-700 hover:underline pointer-coarse:py-2"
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
          <QuantityInput
            value={newQuantity}
            onChange={setNewQuantity}
            placeholder="Menny."
            className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm"
          />
          <UnitSelect
            value={newUnit}
            unitList={unitList}
            onChange={setNewUnit}
            className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-stone-50 px-2 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="flex-1 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            Hozzáad
          </button>
        </div>
      </form>
    </aside>
  );
}

import { useRef, useState } from "react";
import { Check } from "lucide-react";
import { clearBought, setBought } from "./api";
import { formatQuantity } from "./text";
import { itemKey, type ShoppingItem, type ShoppingListData } from "./types";

type Props = {
  list: ShoppingListData;
  onChanged: () => Promise<void>;
  onError: (error: unknown) => void;
};

export function ShoppingTrip({ list, onChanged, onError }: Props) {
  const [pending, setPending] = useState<ReadonlyMap<string, boolean>>(
    new Map(),
  );
  const lastTap = useRef(new Map<string, number>());
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const isBought = (item: ShoppingItem) =>
    pending.get(itemKey(item)) ?? item.bought;

  async function save(change: () => Promise<void>) {
    const saved = queue.current.then(change);
    queue.current = saved.catch(() => {});
    try {
      await saved;
      await onChanged();
    } catch (err) {
      onError(err);
      await onChanged().catch(() => {});
    }
  }

  async function toggle(item: ShoppingItem) {
    const key = itemKey(item);
    const bought = !isBought(item);
    const tap = (lastTap.current.get(key) ?? 0) + 1;
    lastTap.current.set(key, tap);
    setPending((old) => new Map(old).set(key, bought));

    await save(() => setBought(item, bought));
    if (lastTap.current.get(key) !== tap) return;
    setPending((old) => {
      const next = new Map(old);
      next.delete(key);
      return next;
    });
  }

  const toBuy = list.items.filter((item) => !isBought(item));
  const done = list.items.filter(isBought);
  const progress =
    list.items.length === 0 ? 0 : (done.length / list.items.length) * 100;

  function renderItem(item: ShoppingItem, isDone: boolean) {
    return (
      <li key={itemKey(item)}>
        <button
          type="button"
          onClick={() => toggle(item)}
          className="flex w-full items-center gap-4 px-6 py-4 text-left hover:bg-stone-50"
        >
          <span
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${
              isDone
                ? "border-emerald-700 bg-emerald-700 text-white"
                : "border-stone-300"
            }`}
          >
            {isDone && <Check className="h-3.5 w-3.5" />}
          </span>
          <span
            className={`flex-1 text-sm font-medium ${
              isDone ? "text-stone-400 line-through" : "text-stone-800"
            }`}
          >
            {item.name}
            {item.have && !isDone && (
              <span className="block text-xs font-normal text-stone-500">
                ebből már megvan: {formatQuantity(item.have.quantity)}{" "}
                {item.have.unit}
              </span>
            )}
          </span>
          {item.quantity !== null && (
            <span
              className={`rounded-md px-2 py-1 text-xs font-semibold ${
                isDone
                  ? "bg-stone-100 text-stone-400"
                  : "bg-emerald-50 text-emerald-700"
              }`}
            >
              {item.quantity.toLocaleString("hu-HU")} {item.unit}
            </span>
          )}
        </button>
      </li>
    );
  }

  return (
    <section className="mx-auto max-w-2xl">
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-stone-900">Bevásárlás</h2>
            <p className="text-xs text-stone-400">
              Kattints a tételekre a kipipáláshoz
            </p>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold text-emerald-700">
              {done.length} / {list.items.length}
            </div>
            <div className="text-xs text-stone-400">megvéve</div>
          </div>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-stone-100">
          <div
            className="h-full rounded-full bg-emerald-600 transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {list.items.length === 0 ? (
        <p className="mt-6 text-center text-stone-500">
          A lista üres. Pipáld ki a Receptjeim oldalon, mit főzöl.
        </p>
      ) : (
        <ul className="mt-6 divide-y divide-stone-100 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-stone-200">
          {toBuy.map((item) => renderItem(item, false))}
          {done.map((item) => renderItem(item, true))}
        </ul>
      )}

      {done.length > 0 && (
        <button
          type="button"
          onClick={() => save(clearBought)}
          className="mx-auto mt-4 block text-sm text-stone-500 hover:text-emerald-700 hover:underline"
        >
          Pipák törlése (új bevásárlás)
        </button>
      )}
    </section>
  );
}

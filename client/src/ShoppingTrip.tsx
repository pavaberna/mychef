import { useState } from "react";
import { Check } from "lucide-react";
import { itemKey, type ShoppingItem, type ShoppingListData } from "./types";

const STORAGE_KEY = "mychef-bought";

function loadBought(): string[] {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
}

type Props = {
  list: ShoppingListData;
};

export function ShoppingTrip({ list }: Props) {
  const [bought, setBought] = useState<string[]>(loadBought);

  function saveBought(next: string[]) {
    setBought(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  function toggle(item: ShoppingItem) {
    const key = itemKey(item);
    saveBought(
      bought.includes(key) ? bought.filter((k) => k !== key) : [...bought, key],
    );
  }

  const toBuy = list.items.filter((item) => !bought.includes(itemKey(item)));
  const done = list.items.filter((item) => bought.includes(itemKey(item)));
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
          onClick={() => saveBought([])}
          className="mx-auto mt-4 block text-sm text-stone-500 hover:text-emerald-700 hover:underline"
        >
          Pipák törlése (új bevásárlás)
        </button>
      )}
    </section>
  );
}

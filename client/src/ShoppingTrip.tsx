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
          className="flex w-full items-center gap-4 px-4 py-3.5 text-left hover:bg-stone-50"
        >
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 ${
              isDone
                ? "border-emerald-600 bg-emerald-600 text-white"
                : "border-stone-300"
            }`}
          >
            {isDone && <Check className="h-4 w-4" />}
          </span>
          <span
            className={`flex-1 text-base ${
              isDone ? "text-stone-400 line-through" : "text-stone-800"
            }`}
          >
            {item.name}
          </span>
          {item.quantity !== null && (
            <span className={isDone ? "text-stone-300" : "text-stone-500"}>
              {item.quantity.toLocaleString("hu-HU")} {item.unit}
            </span>
          )}
        </button>
      </li>
    );
  }

  return (
    <section className="mx-auto max-w-xl">
      <div className="rounded-2xl bg-white p-5 shadow">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-stone-800">Bevásárlás</h2>
          <span className="text-sm text-stone-500">
            {done.length} / {list.items.length} megvéve
          </span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-stone-100">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {list.items.length === 0 ? (
        <p className="mt-4 text-center text-stone-500">
          A lista üres. Pipáld ki a Receptek oldalon, mit főzöl.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-stone-100 overflow-hidden rounded-2xl bg-white shadow">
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

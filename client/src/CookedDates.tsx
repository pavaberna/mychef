import { useState, type SubmitEvent } from "react";
import { DateField } from "./DateField";
import { formatDate, useToday } from "./dates";

const VISIBLE_COUNT = 3;

type Props = {
  dates: string[];
  onAdd: (date: string) => Promise<void>;
  onRemove: (date: string) => Promise<void>;
};

// A kártya hátoldalán: mikor készült az étel, a legutóbbi elöl.
export function CookedDates({ dates, onAdd, onRemove }: Props) {
  const today = useToday();
  const [showAll, setShowAll] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const newDate = chosen ?? today;
  const visible = showAll ? dates : dates.slice(0, VISIBLE_COUNT);

  async function run(change: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    await change();
    setBusy(false);
  }

  function handleAdd(e: SubmitEvent) {
    e.preventDefault();
    run(async () => {
      await onAdd(newDate);
      // Ha mentés közben már másik napot választott, azt meghagyjuk.
      setChosen((date) => (date === newDate ? null : date));
    });
  }

  return (
    // Az itteni kattintás ne fordítsa vissza a kártyát.
    <div onClick={(e) => e.stopPropagation()} className="cursor-auto">
      <h4 className="mt-3 text-sm font-medium text-stone-500">Elkészítve</h4>

      {dates.length > 0 && (
        <ul className="mt-1 divide-y divide-stone-100 text-sm">
          {visible.map((date) => (
            <li key={date} className="flex items-center justify-between py-1">
              <span className="text-stone-800">{formatDate(date)}</span>
              <button
                type="button"
                disabled={busy}
                aria-label={`${formatDate(date)} törlése`}
                onClick={() => run(() => onRemove(date))}
                className="text-xs text-stone-400 hover:text-red-600 hover:underline pointer-coarse:px-2 pointer-coarse:py-2"
              >
                Törlés
              </button>
            </li>
          ))}
        </ul>
      )}

      {dates.length > VISIBLE_COUNT && (
        <button
          type="button"
          onClick={() => setShowAll(!showAll)}
          className="text-xs font-semibold text-emerald-700 hover:underline pointer-coarse:py-2"
        >
          {showAll ? "Kevesebb" : `Mind a ${dates.length} alkalom`}
        </button>
      )}

      <form onSubmit={handleAdd} className="mt-2 flex gap-2">
        <DateField
          value={newDate}
          max={today}
          label="Mikor készült"
          onChange={setChosen}
          className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 text-sm"
        />
        <button
          type="submit"
          disabled={busy || newDate > today || dates.includes(newDate)}
          className="shrink-0 rounded-lg bg-stone-100 px-3 py-1.5 text-sm font-semibold text-stone-700 hover:bg-stone-200 disabled:opacity-50"
        >
          Felvétel
        </button>
      </form>
    </div>
  );
}

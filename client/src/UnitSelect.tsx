import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, X } from "lucide-react";
import { addUnit, deleteUnit, errorMessage, type useUnits } from "./api";

const NEW_UNIT = "__new__";
const MANAGE_UNITS = "__manage__";

type UnitList = ReturnType<typeof useUnits>;

function ManageUnits({
  unitList,
  onRemoved,
  onClose,
}: {
  unitList: UnitList;
  onRemoved: (unit: string) => void;
  onClose: () => void;
}) {
  const [error, setError] = useState<string | null>(null);

  async function remove(unit: string) {
    setError(null);
    try {
      await deleteUnit(unit);
      unitList.remove(unit);
      onRemoved(unit);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return createPortal(
    <div
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
      >
        <h2 className="text-lg font-semibold text-stone-800">
          Saját mértékegységek
        </h2>

        {unitList.custom.length === 0 ? (
          <p className="mt-2 text-stone-500">Nincs saját mértékegységed.</p>
        ) : (
          <ul className="mt-3 divide-y divide-stone-100">
            {unitList.custom.map((unit) => (
              <li key={unit} className="flex items-center justify-between py-2">
                <span className="text-stone-800">{unit}</span>
                <button
                  type="button"
                  title="Törlés"
                  onClick={() => remove(unit)}
                  className="rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-stone-600 hover:bg-stone-100"
          >
            Bezárás
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

type Props = {
  value: string;
  unitList: UnitList;
  onChange: (unit: string) => void;
  className: string;
};

export function UnitSelect({ value, unitList, onChange, className }: Props) {
  const [adding, setAdding] = useState(false);
  const [managing, setManaging] = useState(false);
  const [newName, setNewName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  function cancel() {
    setAdding(false);
    setNewName("");
  }

  async function save() {
    const name = newName.trim().toLowerCase();
    if (!name) return cancel();
    try {
      const saved = await addUnit(name);
      unitList.add(saved);
      onChange(saved);
      cancel();
    } catch (err) {
      // A böngésző saját buborékában jelenik meg, közvetlenül a mezőnél.
      inputRef.current?.setCustomValidity(errorMessage(err));
      inputRef.current?.reportValidity();
    }
  }

  function handleSelect(selected: string) {
    if (selected === NEW_UNIT) setAdding(true);
    else if (selected === MANAGE_UNITS) setManaging(true);
    else onChange(selected);
  }

  if (adding) {
    return (
      <span className="contents">
        <input
          ref={inputRef}
          autoFocus
          maxLength={20}
          value={newName}
          onChange={(e) => {
            e.target.setCustomValidity("");
            setNewName(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              save();
            }
            if (e.key === "Escape") cancel();
          }}
          placeholder="pl. üveg"
          className={className}
        />
        <button
          type="button"
          title="Mentés"
          onClick={save}
          className="shrink-0 rounded p-1 text-emerald-600 hover:bg-emerald-50"
        >
          <Check className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Mégse"
          onClick={cancel}
          className="shrink-0 rounded p-1 text-stone-400 hover:bg-stone-100"
        >
          <X className="h-4 w-4" />
        </button>
      </span>
    );
  }

  return (
    <>
      <select
        value={value}
        onChange={(e) => handleSelect(e.target.value)}
        className={className}
      >
        <option value="">–</option>
        {unitList.units.map((unit) => (
          <option key={unit} value={unit}>
            {unit}
          </option>
        ))}
        <option value={NEW_UNIT}>+ Új egység…</option>
        {unitList.custom.length > 0 && (
          <option value={MANAGE_UNITS}>Egységek kezelése…</option>
        )}
      </select>
      {managing && (
        <ManageUnits
          unitList={unitList}
          onRemoved={(unit) => unit === value && onChange("")}
          onClose={() => setManaging(false)}
        />
      )}
    </>
  );
}

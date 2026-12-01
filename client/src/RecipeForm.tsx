import { useState, type FormEvent } from "react";

const UNITS = [
  "g",
  "dkg",
  "kg",
  "ml",
  "dl",
  "l",
  "db",
  "ek",
  "tk",
  "mk",
  "csomag",
];

type Row = { name: string; quantity: string; unit: string };

const emptyRow = (): Row => ({ name: "", quantity: "", unit: "" });

type Props = {
  onSaved: () => void;
  onCancel: () => void;
};

export function RecipeForm({ onSaved, onCancel }: Props) {
  const [name, setName] = useState("");
  const [rows, setRows] = useState<Row[]>([emptyRow(), emptyRow(), emptyRow()]);
  const [error, setError] = useState<string | null>(null);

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

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const res = await fetch("/api/recipes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        ingredients: rows.map((row) => ({
          name: row.name,
          quantity: row.quantity === "" ? null : Number(row.quantity),
          unit: row.unit || null,
        })),
      }),
    });

    if (!res.ok) {
      const data = await res.json();
      setError(data.error);
      return;
    }
    onSaved();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6 rounded-2xl bg-white p-6 shadow"
    >
      <h2 className="text-xl font-semibold">Új recept</h2>

      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Recept neve, pl. Palacsinta"
        required
        className="w-full rounded-lg border border-stone-300 px-3 py-2"
      />

      <div className="space-y-2">
        <h3 className="font-medium text-stone-700">Hozzávalók</h3>

        {rows.map((row, index) => (
          <div key={index} className="flex gap-2">
            <input
              value={row.name}
              onChange={(e) => updateRow(index, "name", e.target.value)}
              placeholder="Megnevezés"
              className="flex-1 rounded-lg border border-stone-300 px-3 py-2"
            />
            <input
              type="number"
              min="0"
              step="any"
              value={row.quantity}
              onChange={(e) => updateRow(index, "quantity", e.target.value)}
              placeholder="Mennyiség"
              className="w-28 rounded-lg border border-stone-300 px-3 py-2"
            />
            <select
              value={row.unit}
              onChange={(e) => updateRow(index, "unit", e.target.value)}
              className="w-24 rounded-lg border border-stone-300 px-3 py-2"
            >
              <option value="">–</option>
              {UNITS.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => removeRow(index)}
              disabled={rows.length === 1}
              className="px-2 text-stone-400 hover:text-red-600 disabled:opacity-30"
            >
              ✕
            </button>
          </div>
        ))}

        <button
          type="button"
          onClick={addRow}
          className="text-emerald-700 hover:underline"
        >
          + Új sor
        </button>
      </div>

      {error && <p className="text-red-600">{error}</p>}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg px-4 py-2 text-stone-600 hover:bg-stone-100"
        >
          Mégse
        </button>
        <button
          type="submit"
          className="rounded-lg bg-emerald-600 px-4 py-2 text-white hover:bg-emerald-700"
        >
          Mentés
        </button>
      </div>
    </form>
  );
}

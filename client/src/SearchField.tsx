import { useRef } from "react";
import { Search, X } from "lucide-react";

type Props = {
  value: string;
  onChange: (value: string) => void;
};

export function SearchField({ value, onChange }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  function clear() {
    onChange("");
    inputRef.current?.focus();
  }

  return (
    <form
      role="search"
      onSubmit={(e) => {
        // A lista gépelés közben szűr. Enterre csak a mobil billentyűzet tűnik el.
        e.preventDefault();
        if (matchMedia("(pointer: coarse)").matches) inputRef.current?.blur();
      }}
      className="relative w-full sm:w-64"
    >
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
      <input
        ref={inputRef}
        type="search"
        enterKeyHint="search"
        aria-label="Recept keresése"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onChange("");
        }}
        placeholder="Recept keresése..."
        className="w-full rounded-lg border border-stone-200 bg-white py-2 pl-9 pr-10 text-sm"
      />
      {value && (
        <button
          type="button"
          title="Keresés törlése"
          onClick={clear}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-stone-400 hover:text-stone-700"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </form>
  );
}

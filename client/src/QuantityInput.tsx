import type { ComponentProps } from "react";

type Props = Omit<ComponentProps<"input">, "value" | "onChange"> & {
  value: string;
  onChange: (value: string) => void;
};

// Szövegmező számbillentyűzettel. A type="number" mező böngészőtől függően
// nem fogadja el a tizedesvesszőt.
export function QuantityInput({ onChange, ...props }: Props) {
  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      maxLength={10}
      pattern="[0-9]+([.,][0-9]*)?"
      title="Szám, pl. 2 vagy 1,5"
      onChange={(e) => onChange(e.target.value.replace(/[^0-9.,]/g, ""))}
    />
  );
}

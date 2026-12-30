import { useEffect, useRef } from "react";

type Props = {
  value: string;
  onChange: (date: string) => void;
  className: string;
};

// Gépelés közben a dátum átmenetileg üres vagy félkész. Ilyenkor nem szólunk,
// és nem is írjuk felül a mezőt, különben nem lehetne végig beírni.
export function DateField({ value, onChange, className }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  function showValue() {
    const input = inputRef.current;
    if (input && input.value !== value) input.value = value;
  }

  useEffect(showValue, [value]);

  return (
    <input
      ref={inputRef}
      type="date"
      defaultValue={value}
      // Felső határ nélkül a Chrome hatjegyű évet is elfogad.
      max="9999-12-31"
      onChange={(e) => {
        if (e.target.value >= "2000-01-01") onChange(e.target.value);
      }}
      onBlur={showValue}
      className={className}
    />
  );
}

import { useEffect, useRef } from "react";

type Props = {
  value: string;
  max?: string;
  label?: string;
  onChange: (date: string) => void;
  className: string;
};

export function DateField({
  value,
  max = "9999-12-31",
  label,
  onChange,
  className,
}: Props) {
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
      max={max}
      aria-label={label}
      onChange={(e) => {
        if (e.target.value >= "2000-01-01") onChange(e.target.value);
      }}
      onBlur={showValue}
      className={className}
    />
  );
}

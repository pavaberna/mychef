import { useEffect, useState } from "react";

// A napokat "2026-12-30" alakú szövegként kezeljük, helyi idő szerint.
export function toDateString(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function parseDate(text: string) {
  const [year, month, day] = text.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(text: string, count: number) {
  const date = parseDate(text);
  date.setDate(date.getDate() + count);
  return toDateString(date);
}

// "január 6–12." vagy "december 30. – január 5." Az év a dátumválasztóban látszik.
export function formatRange(from: string, to: string) {
  const [first, last] = [from, to].map((text) =>
    parseDate(text).toLocaleDateString("hu-HU", {
      month: "long",
      day: "numeric",
    }),
  );
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  return sameMonth
    ? `${first.slice(0, -1)}–${parseDate(to).getDate()}.`
    : `${first} – ${last}`;
}

// "2026-12-23" -> "2026.12.23."
export function formatDate(text: string) {
  return `${text.replaceAll("-", ".")}.`;
}

// A mai nap. Éjfél után magától átvált, akkor is, ha az app nyitva maradt.
export function useToday() {
  const [today, setToday] = useState(() => toDateString(new Date()));

  useEffect(() => {
    const update = () => setToday(toDateString(new Date()));
    const timer = setInterval(update, 60_000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return today;
}

import { useEffect, useRef, useState } from "react";
import { fetchHousehold } from "./api";
import type { MyHousehold } from "./types";

// A saját háztartás betöltése és módosítása.
export function useHousehold(onError: (error: unknown) => void) {
  const [household, setHousehold] = useState<MyHousehold | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const busyRef = useRef(false);

  useEffect(() => {
    let active = true;
    fetchHousehold().then(
      (fresh) => active && setHousehold(fresh),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  function retry() {
    setFailed(false);
    setAttempt(attempt + 1);
  }

  async function run(action: () => Promise<unknown>) {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    let succeeded = false;
    try {
      await action();
      succeeded = true;
    } catch (err) {
      onError(err);
    }
    // Hiba után is frissít: lehet, hogy közben más már módosította.
    await fetchHousehold().then(setHousehold, (err) => {
      if (succeeded) onError(err);
    });
    busyRef.current = false;
    setBusy(false);
    return succeeded;
  }

  return { household, failed, busy, retry, run };
}

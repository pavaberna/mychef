import { useEffect, useRef } from "react";
import { fetchVersion } from "./api";

const INTERVAL_MS = 5000;

export function useChanges(reload: () => Promise<void>) {
  const latestReload = useRef(reload);
  useEffect(() => {
    latestReload.current = reload;
  });

  useEffect(() => {
    let seen: string | null = null;
    let checking = false;

    async function check() {
      if (checking || document.hidden) return;
      checking = true;
      try {
        const version = await fetchVersion();
        if (version !== seen) {
          await latestReload.current();
          seen = version;
        }
      } catch {
        return;
      } finally {
        checking = false;
      }
    }

    const timer = setInterval(check, INTERVAL_MS);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, []);
}

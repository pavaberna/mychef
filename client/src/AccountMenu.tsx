import { useEffect, useRef, useState } from "react";
import type { User } from "./types";

type Props = {
  user: User;
  onSignOut: () => Promise<void>;
};

export function AccountMenu({ user, onSignOut }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const title = user.name ?? user.email;

  useEffect(() => {
    if (!open) return;

    function handleClick(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        title={title}
        aria-label="Fiók"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-200 font-semibold text-stone-700 hover:bg-stone-300"
      >
        {[...title][0].toUpperCase()}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-64 rounded-xl border border-stone-200 bg-white p-2 shadow-lg">
          <div className="px-3 py-2">
            {user.name && (
              <p className="truncate font-semibold text-stone-900">
                {user.name}
              </p>
            )}
            <p className="truncate text-sm text-stone-500">{user.email}</p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await onSignOut();
              setBusy(false);
            }}
            className="w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-50"
          >
            Kijelentkezés
          </button>
        </div>
      )}
    </div>
  );
}

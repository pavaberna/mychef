import { useEffect, useRef, useState } from "react";
import type { User } from "./types";

type Props = {
  user: User;
  pendingRequests: number;
  onOpenHousehold: () => void;
  onOpenAdmin: () => void;
  onSignOut: () => Promise<void>;
};

export function AccountMenu({
  user,
  pendingRequests,
  onOpenHousehold,
  onOpenAdmin,
  onSignOut,
}: Props) {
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
        aria-label={
          pendingRequests > 0 ? `Fiók, ${pendingRequests} új kérelem` : "Fiók"
        }
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="relative flex h-10 w-10 items-center justify-center rounded-full bg-stone-200 font-semibold text-stone-700 hover:bg-stone-300"
      >
        {[...title][0].toUpperCase()}
        {pendingRequests > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-700 px-1 text-xs font-bold text-white">
            {pendingRequests}
          </span>
        )}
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
            onClick={() => {
              setOpen(false);
              onOpenHousehold();
            }}
            className="w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-stone-700 hover:bg-stone-100"
          >
            Háztartásom
          </button>
          {user.isAdmin && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenAdmin();
              }}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium text-stone-700 hover:bg-stone-100"
            >
              Felhasználók kezelése
              {pendingRequests > 0 && (
                <span className="text-xs font-semibold text-emerald-700">
                  {pendingRequests} kérelem
                </span>
              )}
            </button>
          )}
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

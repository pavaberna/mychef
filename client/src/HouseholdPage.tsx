import { useState } from "react";
import { renameHousehold } from "./api";
import { MemberList } from "./MemberList";
import { CARD, FIELD, PRIMARY, SMALL } from "./styles";
import { formatMegabytes } from "./text";
import type { User } from "./types";
import { useHousehold } from "./useHousehold";

type Props = {
  user: User;
  onError: (error: unknown) => void;
};

export function HouseholdPage({ user, onError }: Props) {
  const { household, failed, busy, retry, run } = useHousehold(onError);
  // null = nem szerkesztjük a nevet
  const [name, setName] = useState<string | null>(null);

  if (!household) {
    return (
      <div className="py-12 text-center text-stone-500">
        {failed ? (
          <>
            <p>A háztartás betöltése nem sikerült.</p>
            <button type="button" onClick={retry} className={`mt-3 ${PRIMARY}`}>
              Újrapróbálás
            </button>
          </>
        ) : (
          <p>Betöltés...</p>
        )}
      </div>
    );
  }

  const canManage = household.members.some(
    (member) => member.id === user.id && member.isOwner,
  );

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h2 className="text-2xl font-bold text-stone-900">Háztartásom</h2>
      <section className={CARD}>
        {name === null ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="min-w-0 text-lg font-semibold wrap-anywhere text-stone-900">
              {household.name}
            </h3>
            {canManage && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setName(household.name)}
                className={SMALL}
              >
                Átnevezés
              </button>
            )}
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (await run(() => renameHousehold(name))) setName(null);
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <input
              autoFocus
              required
              maxLength={60}
              aria-label="A háztartás neve"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={FIELD}
            />
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className={PRIMARY}>
                Mentés
              </button>
              <button
                type="button"
                onClick={() => setName(null)}
                className={SMALL}
              >
                Mégse
              </button>
            </div>
          </form>
        )}
        <p className="mt-1 text-sm text-stone-500">
          A tagok közösen látják és szerkesztik a recepteket, a menüt és a
          bevásárlólistát.
        </p>
        <div className="mt-3 border-t border-stone-200">
          <MemberList
            household={household}
            canManage={canManage}
            isAdmin={user.isAdmin}
            busy={busy}
            run={run}
          />
        </div>
      </section>
      <section className={CARD} aria-label="Képek tárhelye">
        <h3 className="font-semibold text-stone-900">Képek tárhelye</h3>
        <progress
          aria-label="Foglalt tárhely"
          max={household.imageQuota}
          value={household.imagesUsed}
          className="mt-3 h-2 w-full accent-emerald-700"
        />
        <p className="mt-1 text-sm text-stone-500">
          Foglalt: {formatMegabytes(household.imagesUsed)}, összesen:{" "}
          {formatMegabytes(household.imageQuota)}
        </p>
      </section>
    </div>
  );
}

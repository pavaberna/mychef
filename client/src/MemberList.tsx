import { useState } from "react";
import { addMember, removeMember } from "./api";
import { ConfirmDialog } from "./ConfirmDialog";
import { DANGER, FIELD, PRIMARY } from "./styles";
import type { Member, MyHousehold } from "./types";

type Props = {
  household: MyHousehold;
  canManage: boolean;
  isAdmin: boolean;
  busy: boolean;
  // Végrehajtja a műveletet, majd frissíti a háztartást. Igaz, ha sikerült.
  run: (action: () => Promise<unknown>) => Promise<boolean>;
};

// A háztartás tagjai. A kezelője a tagkeretig vehet fel és távolíthat el embert.
export function MemberList({
  household,
  canManage,
  isAdmin,
  busy,
  run,
}: Props) {
  const [email, setEmail] = useState("");
  const [toRemove, setToRemove] = useState<Member | null>(null);
  const { members, inviteLimit } = household;
  // A kezelő maga nem számít bele a keretbe.
  const room = inviteLimit - (members.length - 1);
  const hasRoom = room > 0;

  return (
    <div>
      <ul className="divide-y divide-stone-200">
        {members.map((member) => (
          <li
            key={member.id}
            className="flex flex-wrap items-center justify-between gap-3 py-3"
          >
            <div className="min-w-0 text-sm">
              <p className="font-medium wrap-anywhere text-stone-900">
                {member.name ?? member.email}
                {member.isOwner && (
                  <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                    Kezelő
                  </span>
                )}
              </p>
              {member.name && (
                <p className="wrap-anywhere text-stone-500">{member.email}</p>
              )}
              {!member.active ? (
                <p className="text-red-700">Az admin letiltotta</p>
              ) : (
                !member.hasJoined && (
                  <p className="text-stone-500">Még nem lépett be</p>
                )
              )}
            </div>
            {canManage && !member.isOwner && member.active && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setToRemove(member)}
                className={DANGER}
              >
                Eltávolítás
              </button>
            )}
          </li>
        ))}
      </ul>

      {canManage && hasRoom && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run(() => addMember(email))) setEmail("");
          }}
          className="mt-3 flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="email"
            required
            maxLength={254}
            autoComplete="off"
            aria-label="Az új tag Google-címe"
            placeholder="Az új tag Google-címe"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={FIELD}
          />
          <button type="submit" disabled={busy} className={PRIMARY}>
            Hozzáadás
          </button>
        </form>
      )}
      {canManage && (
        <p className="mt-3 text-sm text-stone-500">
          {hasRoom
            ? `Még ${room} embert vehetsz fel. Gmail-címmel vagy céges Google-fiókkal tud belépni.`
            : isAdmin
              ? "Betelt a keret. A Felhasználók kezelése oldalon emelheted."
              : "Betelt a keret. Ha szeretnél még valakit felvenni, kérd az admint, hogy bővítse."}
        </p>
      )}

      {toRemove && (
        <ConfirmDialog
          title="Tag eltávolítása"
          message={`Biztosan eltávolítod: ${toRemove.name ?? toRemove.email}? Többé nem tud belépni. A közös receptek megmaradnak.`}
          confirmLabel="Eltávolítás"
          onConfirm={async () => {
            await run(() => removeMember(toRemove.id));
            setToRemove(null);
          }}
          onCancel={() => setToRemove(null)}
        />
      )}
    </div>
  );
}

import { useEffect, useRef, useState, type ReactNode } from "react";
import { admin, errorMessage, fetchAdminOverview } from "./api";
import { ConfirmDialog } from "./ConfirmDialog";
import { formatDate, toDateString } from "./dates";
import { HouseholdPicker } from "./HouseholdPicker";
import { Modal } from "./Modal";
import { CARD, DANGER, FIELD, PRIMARY, SMALL } from "./styles";
import { formatMegabytes } from "./text";
import type {
  AccessRequest,
  AdminOverview,
  AdminUser,
  Household,
  HouseholdChoice,
} from "./types";

const NEW_HOUSEHOLD: HouseholdChoice = { new: true };
const MAX_INVITES = 20;

type Dialog =
  | { type: "move"; user: AdminUser; from: Household }
  | { type: "approve"; request: AccessRequest }
  | { type: "rename"; household: Household }
  | {
      type: "confirm";
      title: string;
      message: string;
      confirmLabel: string;
      action: () => Promise<unknown>;
    };

type Props = {
  onError: (error: unknown) => void;
  onRequestsChanged: () => void;
};

const formatDay = (value: string) => formatDate(toDateString(new Date(value)));

export function AdminPage({ onError, onRequestsChanged }: Props) {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    let active = true;
    fetchAdminOverview().then(
      (fresh) => active && setData(fresh),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  // Minden művelet ezen megy át: végrehajtja, majd frissíti a listát.
  // Igazat ad vissza, ha sikerült.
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
    await fetchAdminOverview().then(setData, onError);
    onRequestsChanged();
    busyRef.current = false;
    setBusy(false);
    return succeeded;
  }

  if (!data) {
    return (
      <div className="py-12 text-center text-stone-500">
        {failed ? (
          <>
            <p>A felhasználók betöltése nem sikerült.</p>
            <button
              type="button"
              onClick={() => {
                setFailed(false);
                setAttempt(attempt + 1);
              }}
              className={`mt-3 ${PRIMARY}`}
            >
              Újrapróbálás
            </button>
          </>
        ) : (
          <p>Betöltés...</p>
        )}
      </div>
    );
  }

  const { households, requests, registrationOpen } = data;
  const pending = requests.filter((request) => !request.rejected);
  const rejected = requests.filter((request) => request.rejected);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h2 className="text-2xl font-bold text-stone-900">
        Felhasználók kezelése
      </h2>

      <NewUserForm
        households={households}
        busy={busy}
        onAdd={(email, household) => run(() => admin.addUser(email, household))}
      />

      <section className={CARD} aria-label="Hozzáférési kérelmek">
        <h3 className="font-semibold text-stone-900">Hozzáférési kérelmek</h3>
        <label className="mt-3 flex cursor-pointer items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={registrationOpen}
            disabled={busy}
            onChange={(e) => {
              const open = e.target.checked;
              run(() => admin.setRegistrationOpen(open));
            }}
            className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-700"
          />
          <span>
            <span className="font-medium">Bárki kérhet hozzáférést</span>
            <span className="block text-stone-500">
              Amíg nem hagyod jóvá, a kérelmező semmit sem lát. Ha ki van
              kapcsolva, csak az léphet be, akit te veszel fel.
            </span>
          </span>
        </label>

        {pending.length > 0 && (
          <ul className="mt-4 divide-y divide-stone-200 border-t border-stone-200">
            {pending.map((request) => (
              <li
                key={request.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <RequestInfo request={request} />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setDialog({ type: "approve", request })}
                    className={PRIMARY}
                  >
                    Jóváhagyás
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(() => admin.rejectRequest(request.id))}
                    className={SMALL}
                  >
                    Elutasítás
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {rejected.length > 0 && (
          <details className="mt-4 border-t border-stone-200 pt-3 text-sm">
            <summary className="cursor-pointer text-stone-600">
              Elutasított kérelmek ({rejected.length})
            </summary>
            <p className="mt-2 text-stone-500">
              Ők nem kérhetnek újra. Ha törlöd a kérelmet, megint kérhetnek.
            </p>
            <ul className="divide-y divide-stone-200">
              {rejected.map((request) => (
                <li
                  key={request.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <RequestInfo request={request} />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(() => admin.deleteRequest(request.id))}
                    className={SMALL}
                  >
                    Törlés
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {households.map((household) => (
        <section
          key={household.id}
          className={CARD}
          aria-label={household.name}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-semibold wrap-anywhere text-stone-900">
                {household.name}
              </h3>
              <p className="text-sm text-stone-500">
                {household.recipeCount} recept, képek:{" "}
                {formatMegabytes(household.imagesUsed)}
                {!household.setupDone && ", a kezelője még nem nevezte el"}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setDialog({ type: "rename", household })}
                className={SMALL}
              >
                Átnevezés
              </button>
              {household.users.length === 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    setDialog({
                      type: "confirm",
                      title: "Háztartás törlése",
                      message: `Biztosan törlöd a(z) „${household.name}” háztartást? Minden adata végleg törlődik, a receptekkel együtt (${household.recipeCount} recept).`,
                      confirmLabel: "Törlés",
                      action: () => admin.deleteHousehold(household.id),
                    })
                  }
                  className={DANGER}
                >
                  Törlés
                </button>
              )}
            </div>
          </div>

          <label className="mt-3 flex flex-wrap items-center gap-2 text-sm text-stone-600">
            Ennyi embert vehet fel a kezelője:
            <select
              aria-label="Tagkeret"
              disabled={busy}
              value={household.inviteLimit}
              onChange={(e) => {
                const limit = Number(e.target.value);
                run(() => admin.setInviteLimit(household.id, limit));
              }}
              className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-sm"
            >
              {Array.from({ length: MAX_INVITES + 1 }, (_, i) => i)
                .filter((limit) => limit >= household.users.length - 1)
                .map((limit) => (
                  <option key={limit} value={limit}>
                    {limit}
                  </option>
                ))}
            </select>
          </label>

          {household.users.length === 0 ? (
            <p className="mt-3 text-sm text-stone-500">Nincs tagja.</p>
          ) : (
            <ul className="mt-3 divide-y divide-stone-200 border-t border-stone-200">
              {household.users.map((user) => (
                <li key={user.id} className="py-3">
                  <UserInfo user={user} />
                  <div className="mt-2 flex flex-wrap gap-2">
                    {!user.isAdmin && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          run(() => admin.setActive(user.id, !user.active))
                        }
                        className={SMALL}
                      >
                        {user.active ? "Letiltás" : "Engedélyezés"}
                      </button>
                    )}
                    {user.deviceCount > 0 && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => run(() => admin.signOutUser(user.id))}
                        className={SMALL}
                      >
                        {user.isAdmin
                          ? "Kiléptetés a többi eszközön"
                          : "Kiléptetés"}
                      </button>
                    )}
                    {!user.isAdmin && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setDialog({ type: "move", user, from: household })
                          }
                          className={SMALL}
                        >
                          Áthelyezés
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setDialog({
                              type: "confirm",
                              title: "Felhasználó törlése",
                              message: `Biztosan törlöd ezt a felhasználót: ${user.email}? Többé nem tud belépni. A háztartás receptjei megmaradnak.`,
                              confirmLabel: "Törlés",
                              action: () => admin.deleteUser(user.id),
                            })
                          }
                          className={DANGER}
                        >
                          Törlés
                        </button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}

      {dialog?.type === "confirm" && (
        <ConfirmDialog
          title={dialog.title}
          message={dialog.message}
          confirmLabel={dialog.confirmLabel}
          onConfirm={async () => {
            await run(dialog.action);
            setDialog(null);
          }}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog?.type === "rename" && (
        <RenameDialog
          household={dialog.household}
          onSave={(name) => admin.renameHousehold(dialog.household.id, name)}
          run={run}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === "approve" && (
        <HouseholdDialog
          title="Kérelem jóváhagyása"
          message={`Melyik háztartásba kerüljön: ${dialog.request.email}? A háztartás tagjai közösen látják a recepteket és a listákat.`}
          confirmLabel="Jóváhagyás"
          households={households}
          onSave={(household) =>
            admin.approveRequest(dialog.request.id, household)
          }
          run={run}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === "move" && (
        <HouseholdDialog
          title="Áthelyezés másik háztartásba"
          message={`${dialog.user.email} ezután az új háztartás adatait látja. A mostani háztartás (${dialog.from.name}) receptjei ott maradnak.`}
          confirmLabel="Áthelyezés"
          households={households.filter(({ id }) => id !== dialog.from.id)}
          onSave={(household) => admin.moveUser(dialog.user.id, household)}
          run={run}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}

function UserInfo({ user }: { user: AdminUser }) {
  const status = !user.active
    ? "Letiltva"
    : user.lastSeenAt === null
      ? "Még nem lépett be"
      : `Utoljára itt járt: ${formatDay(user.lastSeenAt)}`;
  return (
    <div className="min-w-0 text-sm">
      <p className="font-medium wrap-anywhere text-stone-900">
        {user.name ?? user.email}
        {user.isAdmin && (
          <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
            Admin
          </span>
        )}
        {user.isOwner && (
          <span className="ml-2 rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-600">
            Kezelő
          </span>
        )}
      </p>
      {user.name && (
        <p className="wrap-anywhere text-stone-500">{user.email}</p>
      )}
      <p className={user.active ? "text-stone-500" : "text-red-700"}>
        {status}
        {user.deviceCount > 0 && `, ${user.deviceCount} eszközön belépve`}
      </p>
    </div>
  );
}

function RequestInfo({ request }: { request: AccessRequest }) {
  return (
    <div className="min-w-0 text-sm">
      <p className="font-medium wrap-anywhere text-stone-900">
        {request.name ?? request.email}
      </p>
      {request.name && (
        <p className="wrap-anywhere text-stone-500">{request.email}</p>
      )}
      <p className="text-stone-500">{formatDay(request.createdAt)}</p>
    </div>
  );
}

function NewUserForm({
  households,
  busy,
  onAdd,
}: {
  households: Household[];
  busy: boolean;
  onAdd: (email: string, household: HouseholdChoice) => Promise<boolean>;
}) {
  const [email, setEmail] = useState("");
  const [household, setHousehold] = useState(NEW_HOUSEHOLD);
  const domain = email.trim().toLowerCase().split("@")[1] ?? "";
  // Ha a kiválasztott háztartást közben törölték, vissza az alaphelyzetre.
  const choice =
    "id" in household && !households.some(({ id }) => id === household.id)
      ? NEW_HOUSEHOLD
      : household;

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (await onAdd(email, choice)) {
          setEmail("");
          setHousehold(NEW_HOUSEHOLD);
        }
      }}
      className={CARD}
    >
      <h3 className="font-semibold text-stone-900">Új felhasználó</h3>
      <div className="mt-3 grid items-start gap-3 sm:grid-cols-2">
        <div>
          <input
            type="email"
            required
            maxLength={254}
            autoComplete="off"
            aria-label="Google-fiók e-mail-címe"
            placeholder="Google-fiók e-mail-címe"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={FIELD}
          />
          {domain.includes(".") && domain !== "gmail.com" && (
            <p className="mt-1.5 text-xs text-stone-500">
              Belépni Gmail-címmel vagy céges Google-fiókkal lehet. Más levelező
              címe nem fog működni.
            </p>
          )}
        </div>
        <div>
          <HouseholdPicker
            households={households}
            value={choice}
            onChange={setHousehold}
          />
          {"new" in choice && (
            <p className="mt-1.5 text-xs text-stone-500">
              A nevét ő adja meg, amikor először belép.
            </p>
          )}
        </div>
      </div>
      <button type="submit" disabled={busy} className={`mt-3 ${PRIMARY}`}>
        Felvétel
      </button>
    </form>
  );
}

// Űrlap felugró ablakban. Hiba esetén nyitva marad, az üzenettel együtt.
function FormDialog({
  title,
  confirmLabel,
  onSubmit,
  run,
  onClose,
  children,
}: {
  title: string;
  confirmLabel: string;
  onSubmit: () => Promise<unknown>;
  run: (action: () => Promise<unknown>) => Promise<boolean>;
  onClose: () => void;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    let failure: string | null = null;
    await run(() =>
      onSubmit().catch((err: unknown) => {
        failure = errorMessage(err);
      }),
    );
    setBusy(false);
    if (failure) setError(failure);
    else onClose();
  }

  return (
    <Modal
      label={title}
      onClose={onClose}
      className="items-center justify-center p-4"
      panelClassName="max-h-full w-full max-w-sm overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <h2 className="text-lg font-semibold text-stone-800">{title}</h2>
        <div className="mt-3 space-y-3 text-sm wrap-anywhere text-stone-600">
          {children}
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-stone-600 hover:bg-stone-100"
          >
            Mégse
          </button>
          <button type="submit" disabled={busy} className={PRIMARY}>
            {confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}

type DialogProps = {
  run: (action: () => Promise<unknown>) => Promise<boolean>;
  onClose: () => void;
};

function RenameDialog({
  household,
  onSave,
  ...rest
}: DialogProps & {
  household: Household;
  onSave: (name: string) => Promise<unknown>;
}) {
  const [name, setName] = useState(household.name);
  return (
    <FormDialog
      title="Háztartás átnevezése"
      confirmLabel="Mentés"
      onSubmit={() => onSave(name)}
      {...rest}
    >
      <input
        aria-label="A háztartás neve"
        required
        maxLength={60}
        value={name}
        onChange={(e) => setName(e.target.value)}
        className={FIELD}
      />
    </FormDialog>
  );
}

function HouseholdDialog({
  title,
  message,
  confirmLabel,
  households,
  onSave,
  ...rest
}: DialogProps & {
  title: string;
  message: string;
  confirmLabel: string;
  households: Household[];
  onSave: (household: HouseholdChoice) => Promise<unknown>;
}) {
  const [household, setHousehold] = useState(NEW_HOUSEHOLD);
  return (
    <FormDialog
      title={title}
      confirmLabel={confirmLabel}
      onSubmit={() => onSave(household)}
      {...rest}
    >
      <p>{message}</p>
      <HouseholdPicker
        households={households}
        value={household}
        onChange={setHousehold}
      />
    </FormDialog>
  );
}

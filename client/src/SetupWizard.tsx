import { useState } from "react";
import { errorMessage, renameHousehold } from "./api";
import { MemberList } from "./MemberList";
import { CARD, FIELD, PRIMARY, SMALL } from "./styles";
import { useHousehold } from "./useHousehold";

type Props = {
  isAdmin: boolean;
  onDone: () => void;
  onSignOut: () => Promise<void>;
};

// Az első belépéskor jelenik meg: a háztartás elnevezése, és ha a tagkeret
// engedi, a többi tag felvétele. A nevet a legvégén menti, így ha valaki
// közben bezárja, legközelebb újra ezt látja.
export function SetupWizard({ isAdmin, onDone, onSignOut }: Props) {
  const [error, setError] = useState<string | null>(null);
  const showError = (err: unknown) => setError(errorMessage(err));
  const { household, failed, busy, retry, run } = useHousehold(showError);
  const [name, setName] = useState("");
  const [step, setStep] = useState<"name" | "members">("name");
  const [saving, setSaving] = useState(false);

  async function finish() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await renameHousehold(name);
      onDone();
    } catch (err) {
      showError(err);
      setSaving(false);
    }
  }

  const hasMemberStep = (household?.inviteLimit ?? 0) > 0;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-stone-100 p-4 text-stone-800">
      <div className={`w-full max-w-md ${CARD}`}>
        {!household ? (
          <div className="py-8 text-center text-stone-500">
            {failed ? (
              <>
                <p>A betöltés nem sikerült.</p>
                <button
                  type="button"
                  onClick={retry}
                  className={`mt-3 ${PRIMARY}`}
                >
                  Újrapróbálás
                </button>
              </>
            ) : (
              <p>Betöltés...</p>
            )}
          </div>
        ) : (
          <>
            {hasMemberStep && (
              <p className="text-sm font-medium text-emerald-700">
                {step === "name" ? "1" : "2"}. lépés a 2-ből
              </p>
            )}
            {step === "name" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setError(null);
                  if (hasMemberStep) setStep("members");
                  else finish();
                }}
              >
                <h1 className="mt-1 text-xl font-bold text-stone-900">
                  Üdv a MyChefben!
                </h1>
                <p className="mt-2 text-sm text-stone-600">
                  Nevezd el a háztartásodat. A receptek, a menü és a
                  bevásárlólista ehhez tartoznak majd. Később is átnevezheted.
                </p>
                <input
                  autoFocus
                  required
                  // Csupa szóközt a szerver sem fogad el.
                  pattern=".*\S.*"
                  title="Adj meg egy nevet"
                  maxLength={60}
                  aria-label="A háztartás neve"
                  placeholder="Például: Kovács konyha"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={`mt-4 ${FIELD}`}
                />
                <button
                  type="submit"
                  disabled={saving}
                  className={`mt-4 w-full ${PRIMARY}`}
                >
                  {hasMemberStep ? "Tovább" : "Kezdés"}
                </button>
              </form>
            ) : (
              <>
                <h1 className="mt-1 text-xl font-bold text-stone-900">
                  Kivel főzöl együtt?
                </h1>
                <p className="mt-2 text-sm text-stone-600">
                  Akit felveszel, veled közösen látja és szerkeszti a recepteket
                  és a listákat. Ezt később is megteheted.
                </p>
                <div className="mt-2">
                  <MemberList
                    household={household}
                    canManage
                    isAdmin={isAdmin}
                    busy={busy || saving}
                    run={(action) => {
                      setError(null);
                      return run(action);
                    }}
                  />
                </div>
                <div className="mt-5 flex gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setStep("name")}
                    className={SMALL}
                  >
                    Vissza
                  </button>
                  <button
                    type="button"
                    disabled={busy || saving}
                    onClick={finish}
                    className={`flex-1 ${PRIMARY}`}
                  >
                    Kezdés
                  </button>
                </div>
              </>
            )}
          </>
        )}
        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm wrap-anywhere text-red-700"
          >
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={() => onSignOut().catch(showError)}
          className="mt-4 w-full text-center text-sm text-stone-500 hover:underline"
        >
          Kijelentkezés
        </button>
      </div>
    </main>
  );
}

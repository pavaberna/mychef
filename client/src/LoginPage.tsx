import { useEffect, useRef, useState } from "react";
import { ChefHat } from "lucide-react";
import { ApiError, errorMessage, requestAccess, signInWithGoogle } from "./api";
import { showGoogleButton } from "./google";
import type { User } from "./types";

type Props = {
  googleClientId: string;
  message: string;
  onSignedIn: (user: User) => void;
};

export function LoginPage({ googleClientId, message, onSignedIn }: Props) {
  const buttonRef = useRef<HTMLDivElement>(null);
  const onSignedInRef = useRef(onSignedIn);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Ha nincs hozzáférése, de kérhet: ezzel az igazolással küldjük el a kérelmet.
  const [requestCredential, setRequestCredential] = useState<string | null>(
    null,
  );
  const [requestSent, setRequestSent] = useState(false);
  const [buttonFailed, setButtonFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    onSignedInRef.current = onSignedIn;
  });

  useEffect(() => {
    let active = true;

    async function handleCredential(credential: string) {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      setError(null);
      setRequestCredential(null);
      setRequestSent(false);
      try {
        const { user } = await signInWithGoogle(credential);
        onSignedInRef.current(user);
      } catch (err) {
        const request = err instanceof ApiError ? err.request : undefined;
        if (request === "pending") {
          setRequestSent(true);
          return;
        }
        setError(errorMessage(err));
        if (request === "allowed") setRequestCredential(credential);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    }

    if (buttonRef.current) {
      showGoogleButton(
        buttonRef.current,
        googleClientId,
        handleCredential,
      ).catch(() => {
        if (active) setButtonFailed(true);
      });
    }
    return () => {
      active = false;
    };
  }, [googleClientId, attempt]);

  async function sendRequest(credential: string) {
    setBusy(true);
    try {
      await requestAccess(credential);
      setError(null);
      setRequestSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setRequestCredential(null);
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-stone-100 p-4 text-stone-800">
      <div className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <h1 className="flex items-center justify-center gap-2 text-2xl font-bold">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-700 text-white">
            <ChefHat className="h-6 w-6" />
          </span>
          <span>
            My<span className="text-emerald-700">Chef</span>
          </span>
        </h1>
        <p className="mt-4 text-sm text-stone-600">{message}</p>

        <div
          ref={buttonRef}
          className={`mt-6 flex min-h-11 justify-center ${busy ? "pointer-events-none opacity-50" : ""}`}
        />
        {busy && <p className="mt-3 text-sm text-stone-500">Egy pillanat...</p>}

        {buttonFailed && (
          <div className="text-sm text-stone-600">
            <p>
              A Google-belépés nem töltődött be. Ellenőrizd az internetet, és ha
              van reklámblokkolód, kapcsold ki ezen az oldalon.
            </p>
            <button
              type="button"
              onClick={() => {
                setButtonFailed(false);
                setAttempt(attempt + 1);
              }}
              className="mt-3 rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white hover:bg-emerald-800"
            >
              Újrapróbálás
            </button>
          </div>
        )}
        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm wrap-anywhere text-red-700"
          >
            {error}
          </p>
        )}
        {requestCredential && (
          <button
            type="button"
            disabled={busy}
            onClick={() => sendRequest(requestCredential)}
            className="mt-3 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            Hozzáférés kérése
          </button>
        )}
        {requestSent && (
          <p
            role="status"
            className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
          >
            Megkaptuk a kérelmedet. Ha jóváhagyták, itt tudsz majd belépni.
          </p>
        )}
      </div>
    </div>
  );
}

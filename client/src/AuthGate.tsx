import { useEffect, useState } from "react";
import App from "./App";
import { fetchSession, setSignedOutHandler, signOut } from "./api";
import { LoginPage } from "./LoginPage";
import { Modal } from "./Modal";
import { SetupWizard } from "./SetupWizard";
import type { Session } from "./types";

// Eldönti, hogy a belépőoldal vagy maga az app látszik.
export function AuthGate() {
  const [session, setSession] = useState<Session | null>(null);
  const [failed, setFailed] = useState(false);
  // Használat közben járt le a belépés. Az app a háttérben megmarad, így a
  // félig megírt recept sem vész el.
  const [expired, setExpired] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setSignedOutHandler(() => setExpired(true));

    fetchSession().then(setSession, () => setFailed(true));

    // Visszatéréskor megnézi, nem lépett-e ki vagy be közben más egy másik lapon.
    function check() {
      if (document.visibilityState !== "visible") return;
      fetchSession().then(
        (fresh) => {
          if (fresh.user) {
            setSession(fresh);
            setFailed(false);
          }
          setExpired(!fresh.user);
        },
        () => {
          // Nincs kapcsolat: a következő művelet úgyis jelzi.
        },
      );
    }
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [attempt]);

  if (!session) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-stone-100 p-4 text-stone-500">
        {failed ? (
          <>
            <p>A szerver most nem érhető el.</p>
            <button
              type="button"
              onClick={() => {
                setFailed(false);
                setAttempt(attempt + 1);
              }}
              className="mt-3 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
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

  const { user, googleClientId } = session;

  function refreshSession() {
    fetchSession().then(
      (fresh) => {
        if (fresh.user) setSession(fresh);
      },
      () => {
        // Csak a jelvény száma marad régi.
      },
    );
  }

  function handleSignedIn(newUser: NonNullable<Session["user"]>) {
    setSession({ user: newUser, googleClientId, pendingRequests: 0 });
    setExpired(false);
    // A függő kérelmek számát a belépés válasza nem tartalmazza.
    if (newUser.isAdmin) refreshSession();
  }

  if (!user) {
    return (
      <LoginPage
        googleClientId={googleClientId}
        message="Jelentkezz be a Google-fiókoddal."
        onSignedIn={handleSignedIn}
      />
    );
  }

  async function handleSignOut() {
    await signOut();
    setSession({ user: null, googleClientId, pendingRequests: 0 });
    setExpired(false);
  }

  // A key miatt más felhasználónál vagy háztartásnál tiszta lappal indul.
  const key = `${user.id}-${user.householdId}`;

  return (
    <>
      {user.needsSetup ? (
        <SetupWizard
          key={key}
          isAdmin={user.isAdmin}
          onDone={() =>
            setSession({ ...session, user: { ...user, needsSetup: false } })
          }
          onSignOut={handleSignOut}
        />
      ) : (
        <App
          key={key}
          user={user}
          pendingRequests={session.pendingRequests}
          onRequestsChanged={refreshSession}
          onSignOut={handleSignOut}
        />
      )}
      {expired && (
        <Modal
          label="Belépés"
          onClose={() => {}}
          closeOnBackdrop={false}
          className="z-70"
          panelClassName="w-full overflow-y-auto bg-stone-100"
        >
          <LoginPage
            googleClientId={googleClientId}
            message="Lejárt a belépésed. Jelentkezz be újra, és ott folytathatod, ahol abbahagytad."
            onSignedIn={handleSignedIn}
          />
        </Modal>
      )}
    </>
  );
}

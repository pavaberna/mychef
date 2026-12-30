// A Google belépés gombja. A szkriptet a Google szabálya szerint tőlük kell
// betölteni, és csak akkor töltjük be, amikor a belépőoldal megjelenik.
const SCRIPT_URL = "https://accounts.google.com/gsi/client";

type GoogleId = {
  initialize(config: {
    client_id: string;
    callback: (response: { credential: string }) => void;
  }): void;
  renderButton(
    parent: HTMLElement,
    options: Record<string, string | number>,
  ): void;
};

declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

let loading: Promise<GoogleId> | null = null;
let onCredential: (credential: string) => void = () => {};

function loadGoogle(clientId: string) {
  loading ??= new Promise<GoogleId>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    const fail = () => {
      // Így az újrapróbálás tényleg újra letölti.
      loading = null;
      script.remove();
      reject(new Error("A Google-belépés nem töltődött be."));
    };
    script.onerror = fail;
    script.onload = () => {
      const id = window.google?.accounts.id;
      if (!id) return fail();
      // Oldalanként csak egyszer hívható, ezért a visszahívás cserélhető.
      id.initialize({
        client_id: clientId,
        callback: (response) => onCredential(response.credential),
      });
      resolve(id);
    };
    document.head.append(script);
  });
  return loading;
}

export async function showGoogleButton(
  parent: HTMLElement,
  clientId: string,
  handleCredential: (credential: string) => void,
) {
  const id = await loadGoogle(clientId);
  onCredential = handleCredential;
  parent.replaceChildren();
  id.renderButton(parent, {
    type: "standard",
    theme: "outline",
    size: "large",
    text: "signin_with",
    shape: "rectangular",
    width: 280,
    locale: "hu",
  });
}

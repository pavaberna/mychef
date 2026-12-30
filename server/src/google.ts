import { OAuth2Client } from "google-auth-library";

export type GoogleProfile = {
  // A Google-fiók állandó azonosítója. Az e-mail-cím változhat, ez nem.
  subject: string;
  email: string;
  // Biztosan a fiók tulajdonosáé-e a cím. A Google csak a Gmail- és a céges
  // (Workspace) címekért kezeskedik, más szolgáltatónál közben gazdát cserélhetett.
  emailTrusted: boolean;
  name: string | null;
  picture: string | null;
};

export type VerifyCredential = (credential: string) => Promise<GoogleProfile>;

// Ellenőrzi, hogy a belépést tényleg a Google írta alá, a mi appunknak szól,
// és nem járt le.
export function createGoogleVerifier(clientId: string): VerifyCredential {
  const client = new OAuth2Client();

  return async (credential) => {
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: clientId,
    });
    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email) {
      throw new Error("A Google nem küldött azonosítót vagy e-mail-címet");
    }
    const email = payload.email.toLowerCase();
    return {
      subject: payload.sub,
      email,
      emailTrusted:
        payload.email_verified === true &&
        (email.endsWith("@gmail.com") || Boolean(payload.hd)),
      name: payload.name ?? null,
      picture: payload.picture ?? null,
    };
  };
}

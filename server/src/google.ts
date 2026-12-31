import { OAuth2Client } from "google-auth-library";

export type GoogleProfile = {
  subject: string;
  email: string;
  emailTrusted: boolean;
  name: string | null;
  picture: string | null;
};

export type VerifyCredential = (credential: string) => Promise<GoogleProfile>;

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

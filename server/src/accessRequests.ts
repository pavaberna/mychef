import { authDb } from "./db";
import { emailKey } from "./email";
import { HttpError } from "./errors";
import type { GoogleProfile } from "./google";
import { PROVIDER } from "./users";

// Ennél több elbírálatlan kérelem nem gyűlhet össze.
export const MAX_PENDING = 50;

export async function isRegistrationOpen() {
  const result = await authDb.query(
    "SELECT registration_open FROM app_settings",
  );
  return result.rows[0].registration_open as boolean;
}

export async function setRegistrationOpen(open: boolean) {
  await authDb.query("UPDATE app_settings SET registration_open = $1", [open]);
}

export async function countPendingRequests() {
  const result = await authDb.query(
    "SELECT count(*)::int AS count FROM access_requests WHERE NOT rejected",
  );
  return result.rows[0].count as number;
}

// Kérhet-e hozzáférést az, akit nem engedtünk be. Már felvett (pl. letiltott)
// címmel és elutasított fiókkal nem.
export async function requestState(
  profile: GoogleProfile,
): Promise<"allowed" | "pending" | "denied"> {
  if (!profile.emailTrusted || !(await isRegistrationOpen())) return "denied";
  const result = await authDb.query(
    `SELECT
       EXISTS (SELECT 1 FROM users WHERE email_key = $3) OR EXISTS (
         SELECT 1 FROM user_identities WHERE provider = $1 AND subject = $2
       ) AS known,
       (SELECT rejected FROM access_requests
        WHERE provider = $1 AND subject = $2) AS rejected`,
    [PROVIDER, profile.subject, emailKey(profile.email)],
  );
  const { known, rejected } = result.rows[0];
  if (known || rejected === true) return "denied";
  return rejected === false ? "pending" : "allowed";
}

export async function requestAccess(profile: GoogleProfile) {
  const state = await requestState(profile);
  if (state === "denied") {
    throw new HttpError(403, "Ezzel a fiókkal most nem kérhető hozzáférés");
  }
  if (state === "pending") return;
  if ((await countPendingRequests()) >= MAX_PENDING) {
    throw new HttpError(503, "Most túl sok kérelem vár, próbáld meg később");
  }
  await authDb.query(
    `INSERT INTO access_requests (provider, subject, email, email_key, name)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT DO NOTHING`,
    [
      PROVIDER,
      profile.subject,
      profile.email,
      emailKey(profile.email),
      profile.name?.slice(0, 200) ?? null,
    ],
  );
}

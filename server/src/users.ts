import { createHash, randomBytes } from "node:crypto";
import { authDb } from "./db";
import { emailKey } from "./email";
import { HttpError } from "./errors";
import type { GoogleProfile } from "./google";
import { ensureOwner } from "./households";

export const SESSION_DAYS = 30;
export const PROVIDER = "google";

export type User = {
  id: number;
  householdId: number;
  email: string;
  name: string | null;
  picture: string | null;
  isAdmin: boolean;
  // Ő a háztartás kezelője, de még nem nevezte el: a varázslót kell látnia.
  needsSetup: boolean;
};

const USER_COLUMNS = `u.id, u.household_id AS "householdId", u.email, u.name,
  u.picture, u.is_admin AS "isAdmin",
  u.is_owner AND NOT (
    SELECT setup_done FROM households h WHERE h.id = u.household_id
  ) AS "needsSetup"`;

const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

// Az admint mindig az .env jelöli ki, és mindig be tud lépni, így nem lehet
// véletlenül mindenkit kizárni. Ha másik cím kerül oda, a régi elveszti a jogot.
export async function ensureAdmin(email: string) {
  const key = emailKey(email);
  await authDb.transaction(async (client) => {
    await client.query(
      "UPDATE users SET is_admin = false WHERE is_admin AND email_key <> $1",
      [key],
    );
    const updated = await client.query(
      "UPDATE users SET is_admin = true, active = true WHERE email_key = $1",
      [key],
    );
    if (updated.rowCount) return;

    // Új telepítésnél az első háztartásba kerül.
    const household = await client.query(
      "SELECT id FROM households ORDER BY id LIMIT 1",
    );
    await client.query(
      `INSERT INTO users (household_id, email, email_key, is_admin)
       VALUES ($1, $2, $3, true)`,
      [household.rows[0].id, email.trim().toLowerCase(), key],
    );
    await ensureOwner(client, household.rows[0].id);
  });
}

export class UnknownAccountError extends HttpError {}

// Csak az léphet be, akit már felvettek. Első belépéskor az e-mail-cím alapján
// találjuk meg, utána a Google állandó azonosítója alapján.
export async function signIn(profile: GoogleProfile, userAgent: string | null) {
  return authDb.transaction(async (client) => {
    const find = () =>
      client.query(
        `SELECT u.id, u.active FROM users u
         JOIN user_identities i ON i.user_id = u.id
         WHERE i.provider = $1 AND i.subject = $2`,
        [PROVIDER, profile.subject],
      );

    let found = await find();
    if (found.rows.length === 0) {
      if (!profile.emailTrusted) {
        throw new HttpError(
          403,
          `Belépni Gmail-címmel lehet, ez a cím nem az: ${profile.email}`,
        );
      }
      // Ha a felhasználóhoz már másik Google-fiók tartozik, nem köti össze.
      await client.query(
        `INSERT INTO user_identities (provider, subject, user_id)
         SELECT $1, $2, id FROM users WHERE email_key = $3 AND active
         ON CONFLICT DO NOTHING`,
        [PROVIDER, profile.subject, emailKey(profile.email)],
      );
      found = await find();
    }

    if (!found.rows[0]?.active) {
      throw new UnknownAccountError(
        403,
        `Ehhez a fiókhoz nincs hozzáférés: ${profile.email}`,
      );
    }
    const userId = found.rows[0].id as number;

    await client.query(
      "UPDATE users SET name = $2, picture = $3, last_login_at = now() WHERE id = $1",
      [userId, profile.name, profile.picture],
    );
    await client.query("DELETE FROM sessions WHERE expires_at < now()");

    const token = randomBytes(32).toString("base64url");
    await client.query(
      `INSERT INTO sessions (token_hash, user_id, user_agent, expires_at)
       VALUES ($1, $2, $3, now() + make_interval(days => $4))`,
      [
        hashToken(token),
        userId,
        userAgent?.slice(0, 300) ?? null,
        SESSION_DAYS,
      ],
    );
    const user = await client.query(
      `SELECT ${USER_COLUMNS} FROM users u WHERE u.id = $1`,
      [userId],
    );
    return { token, user: user.rows[0] as User };
  });
}

// A belépett felhasználó, ha a belépés érvényes. Minden kérésnél lefut, ezért a
// letiltás és a kiléptetés azonnal érvényesül.
export async function findSession(token: string) {
  const result = await authDb.query(
    `SELECT ${USER_COLUMNS},
       s.expires_at < now() + make_interval(days => $2 - 1) AS "shouldExtend"
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND u.active`,
    [hashToken(token), SESSION_DAYS],
  );
  if (result.rows.length === 0) return null;
  const { shouldExtend, ...user } = result.rows[0];
  return { user: user as User, shouldExtend: shouldExtend as boolean };
}

export async function extendSession(token: string) {
  await authDb.query(
    "UPDATE sessions SET expires_at = now() + make_interval(days => $2) WHERE token_hash = $1",
    [hashToken(token), SESSION_DAYS],
  );
}

export async function signOut(token: string) {
  await authDb.query("DELETE FROM sessions WHERE token_hash = $1", [
    hashToken(token),
  ]);
}

// Minden eszközön kilépteti, kivéve azt, amelyikről a kérés jött.
export async function signOutEverywhere(userId: number, exceptToken: string) {
  await authDb.query(
    "DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2",
    [userId, hashToken(exceptToken)],
  );
}

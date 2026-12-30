import { Router, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import type { PoolClient } from "pg";
import { authDb, householdDb } from "./db";
import { emailKey } from "./email";
import { HttpError } from "./errors";
import { IMAGE_QUOTA, getImageUsage } from "./recipes";
import type { User } from "./users";
import { parseEmail, parseHouseholdName, parseId } from "./validation";

// Lefoglalja a háztartást a tranzakció végéig, így két egyszerre érkező kérés
// sem lépheti túl a keretet. A receptek mentését nem akadályozza.
export async function lockHousehold(client: PoolClient, id: number) {
  const result = await client.query(
    `SELECT id, invite_limit AS "inviteLimit" FROM households
     WHERE id = $1 FOR NO KEY UPDATE`,
    [id],
  );
  if (result.rows.length === 0) {
    throw new HttpError(404, "Ez a háztartás már nem létezik");
  }
  return result.rows[0] as { id: number; inviteLimit: number };
}

export async function countMembers(client: PoolClient, householdId: number) {
  const result = await client.query(
    "SELECT count(*)::int AS count FROM users WHERE household_id = $1",
    [householdId],
  );
  return result.rows[0].count as number;
}

// Ha a háztartásnak nincs kezelője (új, vagy a régi elment), a legrégebbi tagja
// lesz az.
export async function ensureOwner(client: PoolClient, householdId: number) {
  await client.query(
    `UPDATE users SET is_owner = true
     WHERE id = (
       SELECT id FROM users WHERE household_id = $1
       ORDER BY active DESC, id LIMIT 1
     ) AND NOT EXISTS (
       SELECT 1 FROM users WHERE household_id = $1 AND is_owner
     )`,
    [householdId],
  );
}

export async function insertMember(
  client: PoolClient,
  householdId: number,
  email: string,
  takenMessage: string,
) {
  const result = await client.query(
    `INSERT INTO users (household_id, email, email_key)
     VALUES ($1, $2, $3)
     ON CONFLICT (email_key) DO NOTHING
     RETURNING id`,
    [householdId, email, emailKey(email)],
  );
  if (result.rows.length === 0) throw new HttpError(409, takenMessage);
  await client.query("DELETE FROM access_requests WHERE email_key = $1", [
    emailKey(email),
  ]);
  await ensureOwner(client, householdId);
  return result.rows[0].id as number;
}

const currentUser = (res: Response) => res.locals.user as User;

// A saját háztartás módosításához: lefoglalja, és ellenőrzi, hogy ő a kezelője.
async function lockOwnHousehold(client: PoolClient, user: User) {
  const household = await lockHousehold(client, user.householdId);
  const owner = await client.query(
    "SELECT 1 FROM users WHERE id = $1 AND household_id = $2 AND is_owner",
    [user.id, household.id],
  );
  if (owner.rows.length === 0) {
    throw new HttpError(403, "Ezt csak a háztartás kezelője módosíthatja");
  }
  return household;
}

// A saját háztartás: neve és tagjai. Az azonosítója mindig a belépésből jön,
// így más háztartását nem lehet megadni.
export function householdRoutes() {
  const router = Router();

  router.get("/", async (_req, res) => {
    const { householdId } = currentUser(res);
    const [household, members, imagesUsed] = await Promise.all([
      authDb.query(
        `SELECT name, invite_limit AS "inviteLimit" FROM households
         WHERE id = $1`,
        [householdId],
      ),
      authDb.query(
        `SELECT id, email, name, is_owner AS "isOwner", active,
           last_login_at IS NOT NULL AS "hasJoined"
         FROM users WHERE household_id = $1
         ORDER BY is_owner DESC, id`,
        [householdId],
      ),
      getImageUsage(householdDb(householdId)),
    ]);
    res.json({
      ...household.rows[0],
      members: members.rows,
      imagesUsed,
      imageQuota: IMAGE_QUOTA,
    });
  });

  router.put("/", async (req, res) => {
    const name = parseHouseholdName(req.body);
    await authDb.transaction(async (client) => {
      const { id } = await lockOwnHousehold(client, currentUser(res));
      await client.query(
        "UPDATE households SET name = $2, setup_done = true WHERE id = $1",
        [id, name],
      );
    });
    res.status(204).send();
  });

  router.post(
    "/members",
    // Hogy ne lehessen vele címeket próbálgatni.
    rateLimit({
      windowMs: 60 * 60 * 1000,
      limit: 20,
      keyGenerator: (_req, res) => String(currentUser(res).id),
      standardHeaders: true,
      legacyHeaders: false,
      handler: () => {
        throw new HttpError(429, "Túl sok próbálkozás, próbáld újra később");
      },
    }),
    async (req, res) => {
      const email = parseEmail(req.body);
      const id = await authDb.transaction(async (client) => {
        const household = await lockOwnHousehold(client, currentUser(res));
        const count = await countMembers(client, household.id);
        // A kezelő maga nem számít bele a keretbe.
        if (count - 1 >= household.inviteLimit) {
          throw new HttpError(
            409,
            "Több embert most nem vehetsz fel, bővítést az admin adhat",
          );
        }
        return insertMember(
          client,
          household.id,
          email,
          "Ez a cím már használja a MyChefet, az áthelyezéshez szólj az adminnak",
        );
      });
      res.status(201).json({ id });
    },
  );

  router.delete("/members/:id", async (req, res) => {
    const id = parseId(req.params.id);
    await authDb.transaction(async (client) => {
      const user = currentUser(res);
      const household = await lockOwnHousehold(client, user);
      if (id === user.id) {
        throw new HttpError(409, "Magadat nem távolíthatod el");
      }
      const found = await client.query(
        `SELECT is_admin AS "isAdmin", active FROM users
         WHERE id = $1 AND household_id = $2 FOR UPDATE`,
        [id, household.id],
      );
      const member = found.rows[0];
      if (!member) throw new HttpError(404, "Ez a tag már nem létezik");
      // Különben törléssel és újbóli felvétellel megkerülhető lenne a tiltás.
      if (member.isAdmin || !member.active) {
        throw new HttpError(409, "Ezt a tagot csak az admin módosíthatja");
      }
      await client.query("DELETE FROM users WHERE id = $1", [id]);
    });
    res.status(204).send();
  });

  return router;
}

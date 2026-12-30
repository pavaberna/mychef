import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import type { PoolClient } from "pg";
import { isRegistrationOpen, setRegistrationOpen } from "./accessRequests";
import { authDb, householdDb } from "./db";
import { HttpError } from "./errors";
import {
  countMembers,
  ensureOwner,
  insertMember,
  lockHousehold,
} from "./households";
import { getImageUsage } from "./recipes";
import { deleteImage } from "./uploads";
import { SESSION_DAYS, signOutEverywhere, type User } from "./users";
import {
  parseActive,
  parseHousehold,
  parseHouseholdName,
  parseId,
  parseInviteLimit,
  parseNewUser,
  parseRegistration,
  type HouseholdChoice,
} from "./validation";

function requireAdmin(_req: Request, res: Response, next: NextFunction) {
  if (!(res.locals.user as User).isAdmin) {
    throw new HttpError(403, "Ehhez admin jogosultság kell");
  }
  res.set("Cache-Control", "no-store");
  next();
}

const noUser = () => new HttpError(404, "Ez a felhasználó már nem létezik");
const noHousehold = () => new HttpError(404, "Ez a háztartás már nem létezik");
const noRequest = () => new HttpError(404, "Ez a kérelem már nem létezik");

async function getOverview() {
  const [households, users, requests, registrationOpen] = await Promise.all([
    authDb.query(
      `SELECT id, name, invite_limit AS "inviteLimit", setup_done AS "setupDone"
       FROM households ORDER BY id`,
    ),
    // A belépés használat közben hosszabbodik, ezért a lejáratából látszik,
    // mikor járt itt utoljára (napra pontosan).
    authDb.query(
      `SELECT u.id, u.household_id AS "householdId", u.email, u.name,
         u.is_admin AS "isAdmin", u.is_owner AS "isOwner", u.active,
         count(s.token_hash)::int AS "deviceCount",
         greatest(u.last_login_at,
           max(s.expires_at) - make_interval(days => $1)) AS "lastSeenAt"
       FROM users u
       LEFT JOIN sessions s ON s.user_id = u.id AND s.expires_at > now()
       GROUP BY u.id
       ORDER BY u.is_owner DESC, u.id`,
      [SESSION_DAYS],
    ),
    authDb.query(
      `SELECT id, email, name, rejected, created_at AS "createdAt"
       FROM access_requests ORDER BY rejected, id`,
    ),
    isRegistrationOpen(),
  ]);

  return {
    registrationOpen,
    requests: requests.rows,
    households: await Promise.all(
      households.rows.map(async (household) => ({
        ...household,
        recipeCount: await countRecipes(household.id),
        imagesUsed: await getImageUsage(householdDb(household.id)),
        users: users.rows.filter((user) => user.householdId === household.id),
      })),
    ),
  };
}

async function countRecipes(householdId: number) {
  const result = await householdDb(householdId).query(
    "SELECT count(*)::int AS count FROM recipes",
  );
  return result.rows[0].count as number;
}

// Meglévő háztartást választottak, vagy most kell létrehozni. Az újat az első
// tagja nevezi el, amikor először belép.
async function resolveHousehold(client: PoolClient, choice: HouseholdChoice) {
  if ("id" in choice) return (await lockHousehold(client, choice.id)).id;
  const result = await client.query(
    "INSERT INTO households (name) VALUES ('Új háztartás') RETURNING id",
  );
  return result.rows[0].id as number;
}

// Az admint a tagkeret nem korlátozza: ha kell, a keret vele együtt nő.
async function raiseLimit(client: PoolClient, householdId: number) {
  const count = await countMembers(client, householdId);
  if (count > 21)
    throw new HttpError(409, "Egy háztartásban legfeljebb 21 tag lehet");
  await client.query(
    "UPDATE households SET invite_limit = greatest(invite_limit, $2) WHERE id = $1",
    [householdId, count - 1],
  );
}

async function addUser(
  client: PoolClient,
  email: string,
  choice: HouseholdChoice,
) {
  const householdId = await resolveHousehold(client, choice);
  const id = await insertMember(
    client,
    householdId,
    email,
    "Ez a cím már fel van véve",
  );
  await raiseLimit(client, householdId);
  return id;
}

// Az admint az .env jelöli ki. Itt nem módosítható, hogy ne lehessen kizárni.
async function findEditableUser(client: PoolClient, id: number) {
  const result = await client.query(
    `SELECT household_id AS "householdId", is_admin AS "isAdmin"
     FROM users WHERE id = $1 FOR UPDATE`,
    [id],
  );
  const user = result.rows[0];
  if (!user) throw noUser();
  if (user.isAdmin) throw new HttpError(409, "Az admin itt nem módosítható");
  return user as { householdId: number };
}

export function adminRoutes() {
  const router = Router();
  router.use(requireAdmin);

  router.get("/", async (_req, res) => {
    res.json(await getOverview());
  });

  router.put("/registration", async (req, res) => {
    await setRegistrationOpen(parseRegistration(req.body));
    res.status(204).send();
  });

  router.post("/users", async (req, res) => {
    const { email, household } = parseNewUser(req.body);
    const id = await authDb.transaction((client) =>
      addUser(client, email, household),
    );
    res.status(201).json({ id });
  });

  router.put("/users/:id/active", async (req, res) => {
    const id = parseId(req.params.id);
    const active = parseActive(req.body);
    await authDb.transaction(async (client) => {
      await findEditableUser(client, id);
      await client.query("UPDATE users SET active = $2 WHERE id = $1", [
        id,
        active,
      ]);
      // Ha később újra engedélyezik, a régi belépései akkor se éledjenek fel.
      if (!active) {
        await client.query("DELETE FROM sessions WHERE user_id = $1", [id]);
      }
    });
    res.status(204).send();
  });

  router.put("/users/:id/household", async (req, res) => {
    const id = parseId(req.params.id);
    const household = parseHousehold(req.body);
    await authDb.transaction(async (client) => {
      const user = await findEditableUser(client, id);
      const householdId = await resolveHousehold(client, household);
      if (householdId === user.householdId) return;
      await client.query(
        "UPDATE users SET household_id = $2, is_owner = false WHERE id = $1",
        [id, householdId],
      );
      await ensureOwner(client, householdId);
      await ensureOwner(client, user.householdId);
      await raiseLimit(client, householdId);
      // A nyitott appjában még a régi háztartás adatai vannak: lépjen be újra.
      await client.query("DELETE FROM sessions WHERE user_id = $1", [id]);
    });
    res.status(204).send();
  });

  router.post("/users/:id/sign-out", async (req, res) => {
    // Saját magánál az az eszköz bent marad, amelyiken épp dolgozik.
    await signOutEverywhere(parseId(req.params.id), res.locals.token);
    res.status(204).send();
  });

  router.delete("/users/:id", async (req, res) => {
    const id = parseId(req.params.id);
    await authDb.transaction(async (client) => {
      const { householdId } = await findEditableUser(client, id);
      await client.query("DELETE FROM users WHERE id = $1", [id]);
      await ensureOwner(client, householdId);
    });
    res.status(204).send();
  });

  router.put("/households/:id", async (req, res) => {
    const result = await authDb.query(
      "UPDATE households SET name = $2, setup_done = true WHERE id = $1",
      [parseId(req.params.id), parseHouseholdName(req.body)],
    );
    if (result.rowCount === 0) throw noHousehold();
    res.status(204).send();
  });

  router.put("/households/:id/limit", async (req, res) => {
    const id = parseId(req.params.id);
    const limit = parseInviteLimit(req.body);
    await authDb.transaction(async (client) => {
      await lockHousehold(client, id);
      if (limit < (await countMembers(client, id)) - 1) {
        throw new HttpError(
          409,
          "Ennél több tagja van, előbb távolíts el valakit",
        );
      }
      await client.query(
        "UPDATE households SET invite_limit = $2 WHERE id = $1",
        [id, limit],
      );
    });
    res.status(204).send();
  });

  // Minden adatával együtt töröl, ezért csak tagok nélküli háztartásnál lehet.
  router.delete("/households/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const images = await authDb.transaction(async (client) => {
      const found = await client.query(
        "SELECT id FROM households WHERE id = $1 FOR UPDATE",
        [id],
      );
      if (found.rows.length === 0) throw noHousehold();
      const members = await client.query(
        "SELECT 1 FROM users WHERE household_id = $1 LIMIT 1",
        [id],
      );
      if (members.rows.length > 0) {
        throw new HttpError(409, "Előbb helyezd át vagy töröld a tagjait");
      }
      const recipes = await householdDb(id).query(
        "SELECT image_path FROM recipes WHERE image_path IS NOT NULL",
      );
      await client.query("DELETE FROM households WHERE id = $1", [id]);
      return recipes.rows.map((row) => row.image_path as string);
    });
    for (const image of images) deleteImage(image);
    res.status(204).send();
  });

  router.post("/requests/:id/approve", async (req, res) => {
    const id = parseId(req.params.id);
    const household = parseHousehold(req.body);
    await authDb.transaction(async (client) => {
      const result = await client.query(
        "DELETE FROM access_requests WHERE id = $1 RETURNING *",
        [id],
      );
      const request = result.rows[0];
      if (!request) throw noRequest();
      const userId = await addUser(client, request.email, household);
      // Pontosan azt a Google-fiókot engedjük be, amelyik a kérelmet küldte.
      await client.query(
        "INSERT INTO user_identities (provider, subject, user_id) VALUES ($1, $2, $3)",
        [request.provider, request.subject, userId],
      );
      await client.query("UPDATE users SET name = $2 WHERE id = $1", [
        userId,
        request.name,
      ]);
    });
    res.status(204).send();
  });

  router.post("/requests/:id/reject", async (req, res) => {
    const result = await authDb.query(
      "UPDATE access_requests SET rejected = true WHERE id = $1",
      [parseId(req.params.id)],
    );
    if (result.rowCount === 0) throw noRequest();
    res.status(204).send();
  });

  // Az elutasított törlése után az illető újra kérhet hozzáférést.
  router.delete("/requests/:id", async (req, res) => {
    await authDb.query("DELETE FROM access_requests WHERE id = $1", [
      parseId(req.params.id),
    ]);
    res.status(204).send();
  });

  return router;
}

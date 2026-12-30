import {
  Router,
  type CookieOptions,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { rateLimit } from "express-rate-limit";
import {
  countPendingRequests,
  requestAccess,
  requestState,
} from "./accessRequests";
import { householdDb } from "./db";
import { HttpError } from "./errors";
import type { GoogleProfile, VerifyCredential } from "./google";
import {
  SESSION_DAYS,
  UnknownAccountError,
  extendSession,
  findSession,
  signIn,
  signOut,
  type User,
} from "./users";
import { parseCredential } from "./validation";

const production = process.env.NODE_ENV === "production";

// A __Host- előtagú sütit a böngésző csak HTTPS-en, és csak erre a pontos
// címre fogadja el: másik aldomain (pl. a SongQuiz) nem írhatja felül.
const COOKIE_NAME = production ? "__Host-mychef" : "mychef-session";
const COOKIE_OPTIONS: CookieOptions = {
  // JavaScriptből nem olvasható, így egy hibás szkript sem tudja ellopni.
  httpOnly: true,
  secure: production,
  sameSite: "lax",
  path: "/",
};

function readToken(req: Request) {
  for (const part of (req.get("cookie") ?? "").split(";")) {
    const [name, value] = part.trim().split("=");
    if (name === COOKIE_NAME && value) return value;
  }
  return null;
}

function setToken(res: Response, token: string) {
  res.cookie(COOKIE_NAME, token, {
    ...COOKIE_OPTIONS,
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
  });
}

async function currentUser(req: Request, res: Response) {
  const token = readToken(req);
  const session = token ? await findSession(token) : null;
  if (!token || !session) return null;

  // Naponta legfeljebb egyszer meghosszabbítjuk, így aki használja az appot,
  // annak nem kell újra belépnie.
  if (session.shouldExtend) {
    await extendSession(token);
    setToken(res, token);
  }
  return { user: session.user, token };
}

// Más weboldalról (és más aldomainről) indított módosítást nem fogadunk el,
// különben egy idegen oldal a belépett felhasználó nevében küldhetne kérést.
export function rejectForeignRequests(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();

  const site = req.get("sec-fetch-site");
  const origin = req.get("origin");
  const allowed = site
    ? site === "same-origin" || site === "none"
    : !origin ||
      (URL.canParse(origin) && new URL(origin).host === req.get("host"));
  if (!allowed) throw new HttpError(403, "Más oldalról érkező kérés");
  next();
}

export async function requireUser(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const current = await currentUser(req, res);
  if (!current) throw new HttpError(401, "Jelentkezz be a folytatáshoz");
  const { user, token } = current;
  res.locals.user = user;
  res.locals.token = token;
  res.locals.db = householdDb(user.householdId);
  // Személyes adat: megosztott gyorsítótár nem tárolhatja.
  res.set("Cache-Control", "private, no-cache");
  next();
}

// Csak az kerüljön a böngészőbe, amire a felületnek szüksége van.
const publicUser = (user: User) => ({
  id: user.id,
  householdId: user.householdId,
  email: user.email,
  name: user.name,
  isAdmin: user.isAdmin,
  needsSetup: user.needsSetup,
});

const limiter = (windowMinutes: number, limit: number, message: string) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: () => {
      throw new HttpError(429, message);
    },
  });

export function authRoutes(options: {
  googleClientId: string;
  verifyCredential: VerifyCredential;
}) {
  const router = Router();
  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  router.get("/session", async (req, res) => {
    const user = (await currentUser(req, res))?.user;
    res.json({
      user: user ? publicUser(user) : null,
      googleClientId: options.googleClientId,
      pendingRequests: user?.isAdmin ? await countPendingRequests() : 0,
    });
  });

  async function readProfile(req: Request): Promise<GoogleProfile> {
    const credential = parseCredential(req.body);
    try {
      return await options.verifyCredential(credential);
    } catch (error) {
      console.warn("Google-belépés elutasítva:", (error as Error).message);
      throw new HttpError(401, "A Google-belépés nem sikerült, próbáld újra");
    }
  }

  router.post(
    "/google",
    limiter(15, 30, "Túl sok belépési kísérlet, próbáld újra negyedóra múlva"),
    async (req, res) => {
      const profile = await readProfile(req);
      const oldToken = readToken(req);
      const { token, user } = await signIn(
        profile,
        req.get("user-agent") ?? null,
      ).catch(async (error: unknown) => {
        if (!(error instanceof UnknownAccountError)) throw error;
        throw new HttpError(error.status, error.message, {
          request: await requestState(profile),
        });
      });
      if (oldToken) await signOut(oldToken);
      setToken(res, token);
      res.json({ user: publicUser(user) });
    },
  );

  // Hozzáférés kérése. Ugyanazt a Google-igazolást küldi, mint a belépés, így
  // csak valódi, saját Google-fiókkal lehet kérni.
  router.post(
    "/request",
    limiter(60, 5, "Túl sok kérelem, próbáld újra egy óra múlva"),
    async (req, res) => {
      await requestAccess(await readProfile(req));
      res.status(204).send();
    },
  );

  router.post("/logout", async (req, res) => {
    const token = readToken(req);
    if (token) await signOut(token);
    res.clearCookie(COOKIE_NAME, COOKIE_OPTIONS);
    res.status(204).send();
  });

  return router;
}

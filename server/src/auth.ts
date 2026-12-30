import {
  Router,
  type CookieOptions,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { rateLimit } from "express-rate-limit";
import { householdDb } from "./db";
import { HttpError } from "./errors";
import type { GoogleProfile, VerifyCredential } from "./google";
import {
  SESSION_DAYS,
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
  return session.user;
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
  const user = await currentUser(req, res);
  if (!user) throw new HttpError(401, "Jelentkezz be a folytatáshoz");
  res.locals.user = user;
  res.locals.db = householdDb(user.householdId);
  // Személyes adat: megosztott gyorsítótár nem tárolhatja.
  res.set("Cache-Control", "private, no-cache");
  next();
}

// Csak az kerüljön a böngészőbe, amire a felületnek szüksége van.
const publicUser = ({ id, email, name, isAdmin }: User) => ({
  id,
  email,
  name,
  isAdmin,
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
    const user = await currentUser(req, res);
    res.json({
      user: user && publicUser(user),
      googleClientId: options.googleClientId,
    });
  });

  router.post(
    "/google",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 30,
      standardHeaders: true,
      legacyHeaders: false,
      handler: () => {
        throw new HttpError(
          429,
          "Túl sok belépési kísérlet, próbáld újra negyedóra múlva",
        );
      },
    }),
    async (req, res) => {
      const credential = parseCredential(req.body);
      let profile: GoogleProfile;
      try {
        profile = await options.verifyCredential(credential);
      } catch (error) {
        console.warn("Google-belépés elutasítva:", (error as Error).message);
        throw new HttpError(401, "A Google-belépés nem sikerült, próbáld újra");
      }

      const oldToken = readToken(req);
      const { token, user } = await signIn(
        profile,
        req.get("user-agent") ?? null,
      );
      if (oldToken) await signOut(oldToken);
      setToken(res, token);
      res.json({ user: publicUser(user) });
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

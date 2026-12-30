import fs from "node:fs";
import path from "node:path";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import { ZodError } from "zod";
import { addCookedDate, archivePastMeals, removeCookedDate } from "./cookLog";
import { addCustomUnit, deleteCustomUnit, getCustomUnits } from "./customUnits";
import { adminRoutes } from "./admin";
import { authRoutes, rejectForeignRequests, requireUser } from "./auth";
import { getDatabaseTime, type Db } from "./db";
import { HttpError } from "./errors";
import type { VerifyCredential } from "./google";
import { householdRoutes } from "./households";
import {
  addToMealPlan,
  getMealPlan,
  removeFromMealPlan,
  setMealPlanDate,
} from "./mealPlan";
import {
  createRecipe,
  deleteRecipe,
  getAllIngredients,
  getAllRecipes,
  hasImage,
  updateRecipe,
} from "./recipes";
import { securityHeaders } from "./security";
import {
  addCustomItem,
  cleanUpAdjustments,
  deleteCustomItem,
  getShoppingList,
  removeShoppingItem,
  restoreShoppingItems,
  saveShoppingOrder,
  setIngredientQuantity,
  updateCustomItem,
} from "./shoppingList";
import {
  TOO_LARGE,
  deleteImage,
  saveImage,
  uploadImage,
  uploadsDir,
} from "./uploads";
import {
  parseAmount,
  parseCustomItem,
  parseDate,
  parseId,
  parseOrder,
  parsePlanDate,
  parseRecipe,
  parseUnitName,
} from "./validation";

// Az útvonalakban nincs try/catch: az Express 5 a hibát továbbadja a fájl
// végén lévő közös hibakezelőnek.
export function createApp(options: {
  googleClientId: string;
  verifyCredential: VerifyCredential;
}) {
  const app = express();
  app.disable("x-powered-by");
  // A fordított proxy (Nginx) adja tovább a látogató címét. Csak belső hálózati
  // címről fogadjuk el, kívülről nem hamisítható.
  app.set("trust proxy", "loopback, linklocal, uniquelocal");
  app.use(securityHeaders);
  app.use(rejectForeignRequests);
  app.use(express.json());

  app.get("/api/health", async (_req, res) => {
    try {
      const time = await getDatabaseTime();
      res.json({ status: "ok", db: "connected", time });
    } catch {
      res.status(500).json({ status: "error", db: "unreachable" });
    }
  });

  app.use("/api/auth", authRoutes(options));

  // Innentől minden API-kérés és kép belépéshez kötött, és a belépett
  // felhasználó háztartásának nevében fut.
  app.use(["/api", "/uploads"], requireUser);

  app.use("/api/admin", adminRoutes());
  app.use("/api/household", householdRoutes());

  app.use(
    "/uploads",
    async (req, res, next) => {
      res.set("X-Content-Type-Options", "nosniff");
      if (!(await hasImage(dbOf(res), `/uploads${req.path}`))) {
        throw new HttpError(404, "Nincs ilyen kép");
      }
      next();
    },
    express.static(uploadsDir, { cacheControl: false, index: false }),
    () => {
      throw new HttpError(404, "Nincs ilyen kép");
    },
  );

  // Minden kérés előtt átvezeti a lejárt terveket, így nem kell külön időzítő,
  // és éjfél után az első megnyitáskor már a friss állapot látszik.
  app.use("/api", async (_req, res, next) => {
    await archivePastMeals(dbOf(res));
    next();
  });

  app.get("/api/recipes", async (_req, res) => {
    res.json(await getAllRecipes(dbOf(res)));
  });

  // A mentés képet alakít át és a megadott linket is letölti, ezért korlátozott.
  const limitSaving = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 150,
    keyGenerator: (_req, res) => String(res.locals.user.id),
    standardHeaders: true,
    legacyHeaders: false,
    handler: () => {
      throw new HttpError(429, "Túl sok mentés, próbáld újra pár perc múlva");
    },
  });

  // Ha a mentés később meghiúsul, a hibakezelő törli az új képet.
  async function saveUpload(req: Request, res: Response) {
    if (!req.file) return null;
    const image = await saveImage(req.file.buffer);
    res.locals.unusedImage = image.path;
    return image;
  }

  app.post("/api/recipes", limitSaving, uploadImage, async (req, res) => {
    const input = parseRecipe(req.body);
    const image = await saveUpload(req, res);
    const recipe = await createRecipe(dbOf(res), input, image);
    res.locals.unusedImage = null;
    res.status(201).json(recipe);
  });

  app.put("/api/recipes/:id", limitSaving, uploadImage, async (req, res) => {
    const id = parseId(req.params.id);
    const input = parseRecipe(req.body);
    const image = await saveUpload(req, res);

    const { oldImagePath } = await updateRecipe(dbOf(res), id, input, image);
    res.locals.unusedImage = null;
    if (image || input.removeImage) deleteImage(oldImagePath);

    await cleanUpAdjustments(dbOf(res));
    res.status(204).send();
  });

  app.delete("/api/recipes/:id", async (req, res) => {
    const { image_path } = await deleteRecipe(
      dbOf(res),
      parseId(req.params.id),
    );
    deleteImage(image_path);
    await cleanUpAdjustments(dbOf(res));
    res.status(204).send();
  });

  app.put("/api/recipes/:id/cooked/:date", async (req, res) => {
    await addCookedDate(
      dbOf(res),
      parseId(req.params.id),
      parseDate(req.params.date),
    );
    res.status(204).send();
  });

  app.delete("/api/recipes/:id/cooked/:date", async (req, res) => {
    await removeCookedDate(
      dbOf(res),
      parseId(req.params.id),
      parseDate(req.params.date),
    );
    res.status(204).send();
  });

  app.get("/api/ingredients", async (_req, res) => {
    res.json(await getAllIngredients(dbOf(res)));
  });

  app.get("/api/units", async (_req, res) => {
    res.json(await getCustomUnits(dbOf(res)));
  });

  app.post("/api/units", async (req, res) => {
    const name = parseUnitName(req.body);
    await addCustomUnit(dbOf(res), name);
    res.status(201).json(name);
  });

  app.delete("/api/units/:name", async (req, res) => {
    await deleteCustomUnit(dbOf(res), req.params.name);
    res.status(204).send();
  });

  app.get("/api/meal-plan", async (_req, res) => {
    res.json(await getMealPlan(dbOf(res)));
  });

  app.post("/api/meal-plan/:recipeId", async (req, res) => {
    await addToMealPlan(dbOf(res), parseId(req.params.recipeId));
    res.status(204).send();
  });

  app.delete("/api/meal-plan/:recipeId", async (req, res) => {
    await removeFromMealPlan(dbOf(res), parseId(req.params.recipeId));
    await cleanUpAdjustments(dbOf(res));
    res.status(204).send();
  });

  app.put("/api/meal-plan/:recipeId", async (req, res) => {
    await setMealPlanDate(
      dbOf(res),
      parseId(req.params.recipeId),
      parsePlanDate(req.body),
    );
    res.status(204).send();
  });

  app.get("/api/shopping-list", async (_req, res) => {
    res.json(await getShoppingList(dbOf(res)));
  });

  app.delete("/api/shopping-list/items/:ingredientId", async (req, res) => {
    await removeShoppingItem(dbOf(res), parseId(req.params.ingredientId));
    res.status(204).send();
  });

  app.delete("/api/shopping-list/removed", async (_req, res) => {
    await restoreShoppingItems(dbOf(res));
    res.status(204).send();
  });

  app.post("/api/shopping-list/custom", async (req, res) => {
    const { name, quantity, unit } = parseCustomItem(req.body);
    res.status(201).json(await addCustomItem(dbOf(res), name, quantity, unit));
  });

  app.put("/api/shopping-list/custom/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const { quantity, unit } = parseAmount(req.body);
    await updateCustomItem(dbOf(res), id, quantity, unit);
    res.status(204).send();
  });

  app.put("/api/shopping-list/items/:ingredientId", async (req, res) => {
    const id = parseId(req.params.ingredientId);
    const { quantity, unit } = parseAmount(req.body);
    if (quantity === null) throw new HttpError(400, "Hibás mennyiség");
    await setIngredientQuantity(dbOf(res), id, quantity, unit);
    res.status(204).send();
  });

  app.delete("/api/shopping-list/custom/:id", async (req, res) => {
    await deleteCustomItem(dbOf(res), parseId(req.params.id));
    res.status(204).send();
  });

  app.put("/api/shopping-list/order", async (req, res) => {
    await saveShoppingOrder(dbOf(res), parseOrder(req.body));
    res.status(204).send();
  });

  app.use("/api", () => {
    throw new HttpError(404, "Nincs ilyen végpont");
  });

  const clientDir = path.resolve("../client/dist");
  if (fs.existsSync(clientDir)) {
    app.use(express.static(clientDir));
    app.use((_req, res) => {
      res.sendFile(path.join(clientDir, "index.html"));
    });
  }

  app.use((error: unknown, req: Request, res: Response, next: NextFunction) => {
    // Ha a mentés nem sikerült, a már feltöltött kép ne maradjon ott.
    deleteImage(res.locals.unusedImage);

    if (res.headersSent) {
      next(error);
      return;
    }

    const known = toHttpError(error);
    if (!known) console.error(`${req.method} ${req.path} sikertelen:`, error);
    res.status(known?.status ?? 500).json({
      ...known?.details,
      error: known?.message ?? "Váratlan hiba történt a szerveren",
    });
  });

  return app;
}

// Az adott kérés háztartásának adatbázisa.
function dbOf(res: Response) {
  const db = res.locals.db as Db | undefined;
  if (!db) throw new Error("A kéréshez nincs háztartás beállítva");
  return db;
}

// Eldönti, mit lát a felhasználó. A váratlan hibák részletei csak a logba kerülnek.
function toHttpError(error: unknown) {
  if (error instanceof HttpError) return error;
  if (error instanceof ZodError) {
    return new HttpError(400, error.issues[0]?.message ?? "Hibás kérés");
  }
  if (error instanceof multer.MulterError) {
    return new HttpError(
      400,
      error.code === "LIMIT_FILE_SIZE" ? TOO_LARGE : "Hibás képfeltöltés",
    );
  }

  const { code, status } = (error ?? {}) as { code?: string; status?: number };
  // Postgres: olyan sorra hivatkozunk, amit közben töröltek.
  if (code === "23503") return new HttpError(404, "Ez a tétel már nem létezik");
  // Az Express saját hibái, pl. hibás JSON vagy túl nagy kérés.
  if (status && status >= 400 && status < 500) {
    return new HttpError(status, "Hibás kérés");
  }
  return null;
}

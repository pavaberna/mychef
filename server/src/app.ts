import fs from "node:fs";
import path from "node:path";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import multer from "multer";
import { ZodError } from "zod";
import { addCookedDate, archivePastMeals, removeCookedDate } from "./cookLog";
import { addCustomUnit, deleteCustomUnit, getCustomUnits } from "./customUnits";
import { pool } from "./db";
import { HttpError } from "./errors";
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
  updateRecipe,
} from "./recipes";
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
import { deleteImage, uploadImage, uploadsDir } from "./uploads";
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
export const app = express();
app.disable("x-powered-by");
app.use(express.json());

app.use(
  "/uploads",
  express.static(uploadsDir, {
    setHeaders: (res) => res.set("X-Content-Type-Options", "nosniff"),
  }),
  (_req, res) => {
    res.status(404).send("Nincs ilyen kép");
  },
);

app.get("/api/health", async (_req, res) => {
  try {
    const result = await pool.query("SELECT now() AS time");
    res.json({ status: "ok", db: "connected", time: result.rows[0].time });
  } catch {
    res.status(500).json({ status: "error", db: "unreachable" });
  }
});

// Minden kérés előtt átvezeti a lejárt terveket, így nem kell külön időzítő,
// és éjfél után az első megnyitáskor már a friss állapot látszik.
app.use("/api", async (_req, _res, next) => {
  await archivePastMeals();
  next();
});

app.get("/api/recipes", async (_req, res) => {
  res.json(await getAllRecipes());
});

app.post("/api/recipes", uploadImage, async (req, res) => {
  const input = parseRecipe(req.body);
  const imagePath = req.file ? `/uploads/${req.file.filename}` : null;
  res.status(201).json(await createRecipe(input, imagePath));
});

app.put("/api/recipes/:id", uploadImage, async (req, res) => {
  const id = parseId(req.params.id);
  const input = parseRecipe(req.body);
  const imagePath = req.file ? `/uploads/${req.file.filename}` : null;

  const { oldImagePath } = await updateRecipe(id, input, imagePath);
  if (imagePath || input.removeImage) deleteImage(oldImagePath);

  await cleanUpAdjustments();
  res.status(204).send();
});

app.delete("/api/recipes/:id", async (req, res) => {
  const { image_path } = await deleteRecipe(parseId(req.params.id));
  deleteImage(image_path);
  await cleanUpAdjustments();
  res.status(204).send();
});

app.put("/api/recipes/:id/cooked/:date", async (req, res) => {
  await addCookedDate(parseId(req.params.id), parseDate(req.params.date));
  res.status(204).send();
});

app.delete("/api/recipes/:id/cooked/:date", async (req, res) => {
  await removeCookedDate(parseId(req.params.id), parseDate(req.params.date));
  res.status(204).send();
});

app.get("/api/ingredients", async (_req, res) => {
  res.json(await getAllIngredients());
});

app.get("/api/units", async (_req, res) => {
  res.json(await getCustomUnits());
});

app.post("/api/units", async (req, res) => {
  const name = parseUnitName(req.body);
  await addCustomUnit(name);
  res.status(201).json(name);
});

app.delete("/api/units/:name", async (req, res) => {
  await deleteCustomUnit(req.params.name);
  res.status(204).send();
});

app.get("/api/meal-plan", async (_req, res) => {
  res.json(await getMealPlan());
});

app.post("/api/meal-plan/:recipeId", async (req, res) => {
  await addToMealPlan(parseId(req.params.recipeId));
  res.status(204).send();
});

app.delete("/api/meal-plan/:recipeId", async (req, res) => {
  await removeFromMealPlan(parseId(req.params.recipeId));
  await cleanUpAdjustments();
  res.status(204).send();
});

app.put("/api/meal-plan/:recipeId", async (req, res) => {
  await setMealPlanDate(parseId(req.params.recipeId), parsePlanDate(req.body));
  res.status(204).send();
});

app.get("/api/shopping-list", async (_req, res) => {
  res.json(await getShoppingList());
});

app.delete("/api/shopping-list/items/:ingredientId", async (req, res) => {
  await removeShoppingItem(parseId(req.params.ingredientId));
  res.status(204).send();
});

app.delete("/api/shopping-list/removed", async (_req, res) => {
  await restoreShoppingItems();
  res.status(204).send();
});

app.post("/api/shopping-list/custom", async (req, res) => {
  const { name, quantity, unit } = parseCustomItem(req.body);
  res.status(201).json(await addCustomItem(name, quantity, unit));
});

app.put("/api/shopping-list/custom/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const { quantity, unit } = parseAmount(req.body);
  await updateCustomItem(id, quantity, unit);
  res.status(204).send();
});

app.put("/api/shopping-list/items/:ingredientId", async (req, res) => {
  const id = parseId(req.params.ingredientId);
  const { quantity, unit } = parseAmount(req.body);
  if (quantity === null) throw new HttpError(400, "Hibás mennyiség");
  await setIngredientQuantity(id, quantity, unit);
  res.status(204).send();
});

app.delete("/api/shopping-list/custom/:id", async (req, res) => {
  await deleteCustomItem(parseId(req.params.id));
  res.status(204).send();
});

app.put("/api/shopping-list/order", async (req, res) => {
  await saveShoppingOrder(parseOrder(req.body));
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

// Eldönti, mit lát a felhasználó. A váratlan hibák részletei csak a logba kerülnek.
function toHttpError(error: unknown) {
  if (error instanceof HttpError) return error;
  if (error instanceof ZodError) {
    return new HttpError(400, error.issues[0]?.message ?? "Hibás kérés");
  }
  if (error instanceof multer.MulterError) {
    return new HttpError(
      400,
      error.code === "LIMIT_FILE_SIZE"
        ? "A kép legfeljebb 5 MB lehet"
        : "Hibás képfeltöltés",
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

app.use((error: unknown, req: Request, res: Response, next: NextFunction) => {
  // Ha a mentés nem sikerült, a már feltöltött kép ne maradjon ott.
  if (req.file) deleteImage(req.file.filename);

  if (res.headersSent) {
    next(error);
    return;
  }

  const known = toHttpError(error);
  if (!known) console.error(`${req.method} ${req.path} sikertelen:`, error);
  res
    .status(known?.status ?? 500)
    .json({ error: known?.message ?? "Váratlan hiba történt a szerveren" });
});

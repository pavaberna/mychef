import fs from "node:fs";
import path from "node:path";
import express from "express";
import { pool, port } from "./db";
import {
  createRecipe,
  deleteRecipe,
  getAllIngredients,
  getAllRecipes,
  updateRecipe,
} from "./recipes";
import multer from "multer";
import {
  addToMealPlan,
  getMealPlan,
  removeFromMealPlan,
  setMealPlanDate,
} from "./mealPlan";
import {
  addCustomItem,
  deleteCustomItem,
  getShoppingList,
  removeShoppingItem,
  restoreShoppingItems,
  saveShoppingOrder,
} from "./shoppingList";

const app = express();
app.use(express.json());

const upload = multer({
  storage: multer.diskStorage({
    destination: "uploads",
    filename: (_req, file, cb) => {
      cb(null, Date.now() + path.extname(file.originalname));
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    cb(null, file.mimetype.startsWith("image/"));
  },
});

app.use("/uploads", express.static("uploads"));

app.get("/api/health", async (_req, res) => {
  try {
    const result = await pool.query("SELECT now() AS time");
    res.json({ status: "ok", db: "connected", time: result.rows[0].time });
  } catch {
    res.status(500).json({ status: "error", db: "unreachable" });
  }
});

app.get("/api/recipes", async (_req, res) => {
  try {
    const recipes = await getAllRecipes();
    res.json(recipes);
  } catch (error) {
    console.error("Receptek lekérése sikertelen:", error);
    res.status(500).json({ error: "Nem sikerült lekérni a recepteket" });
  }
});

app.post("/api/recipes", upload.single("image"), async (req, res) => {
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const description =
    typeof req.body.description === "string" ? req.body.description.trim() : "";
  const ingredients = JSON.parse(req.body.ingredients ?? "[]");
  const imagePath = req.file ? `/uploads/${req.file.filename}` : null;

  if (!name) {
    res.status(400).json({ error: "A recept neve kötelező" });
    return;
  }

  try {
    const recipe = await createRecipe(
      name,
      description || null,
      ingredients,
      imagePath,
    );
    res.status(201).json(recipe);
  } catch (error) {
    console.error("Recept mentése sikertelen:", error);
    res.status(500).json({ error: "Nem sikerült menteni a receptet" });
  }
});

app.put("/api/recipes/:id", upload.single("image"), async (req, res) => {
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const description =
    typeof req.body.description === "string" ? req.body.description.trim() : "";
  const ingredients = JSON.parse(req.body.ingredients ?? "[]");
  const imagePath = req.file ? `/uploads/${req.file.filename}` : null;

  if (!name) {
    res.status(400).json({ error: "A recept neve kötelező" });
    return;
  }

  try {
    const result = await updateRecipe(
      Number(req.params.id),
      name,
      description || null,
      ingredients,
      imagePath,
    );

    if (!result) {
      res.status(404).json({ error: "Nincs ilyen recept" });
      return;
    }

    if (imagePath && result.oldImagePath) {
      fs.rmSync(path.join("uploads", path.basename(result.oldImagePath)), {
        force: true,
      });
    }

    res.status(204).send();
  } catch (error) {
    console.error("Recept módosítása sikertelen:", error);
    res.status(500).json({ error: "Nem sikerült menteni a receptet" });
  }
});

app.delete("/api/recipes/:id", async (req, res) => {
  try {
    const deleted = await deleteRecipe(Number(req.params.id));

    if (!deleted) {
      res.status(404).json({ error: "Nincs ilyen recept" });
      return;
    }

    if (deleted.image_path) {
      fs.rmSync(path.join("uploads", path.basename(deleted.image_path)), {
        force: true,
      });
    }

    res.status(204).send();
  } catch (error) {
    console.error("Recept törlése sikertelen:", error);
    res.status(500).json({ error: "Nem sikerült törölni a receptet" });
  }
});

app.get("/api/ingredients", async (_req, res) => {
  try {
    const ingredients = await getAllIngredients();
    res.json(ingredients);
  } catch (error) {
    console.error("Hozzávalók lekérése sikertelen:", error);
    res.status(500).json({ error: "Nem sikerült lekérni a hozzávalókat" });
  }
});

app.get("/api/meal-plan", async (_req, res) => {
  try {
    res.json(await getMealPlan());
  } catch (error) {
    console.error("Menü lekérése sikertelen:", error);
    res.status(500).json({ error: "Nem sikerült lekérni a menüt" });
  }
});

app.post("/api/meal-plan/:recipeId", async (req, res) => {
  try {
    await addToMealPlan(Number(req.params.recipeId));
    res.status(204).send();
  } catch (error) {
    console.error("Menübe tétel sikertelen:", error);
    res.status(500).json({ error: "Nem sikerült hozzáadni a menühöz" });
  }
});

app.delete("/api/meal-plan/:recipeId", async (req, res) => {
  try {
    await removeFromMealPlan(Number(req.params.recipeId));
    res.status(204).send();
  } catch (error) {
    console.error("Menüből törlés sikertelen:", error);
    res.status(500).json({ error: "Nem sikerült törölni a menüből" });
  }
});

app.put("/api/meal-plan/:recipeId", async (req, res) => {
  try {
    await setMealPlanDate(
      Number(req.params.recipeId),
      req.body.planDate ?? null,
    );
    res.status(204).send();
  } catch (error) {
    console.error("Nap mentése sikertelen:", error);
    res.status(500).json({ error: "Nem sikerült menteni a napot" });
  }
});

app.get("/api/shopping-list", async (_req, res) => {
  try {
    res.json(await getShoppingList());
  } catch (error) {
    console.error("Bevásárlólista lekérése sikertelen:", error);
    res.status(500).json({ error: "Nem sikerült lekérni a bevásárlólistát" });
  }
});

app.delete("/api/shopping-list/items/:ingredientId", async (req, res) => {
  try {
    await removeShoppingItem(Number(req.params.ingredientId));
    res.status(204).send();
  } catch (error) {
    console.error("Tétel törlése sikertelen:", error);
    res.status(500).json({ error: "Nem sikerült törölni a tételt" });
  }
});

app.delete("/api/shopping-list/removed", async (_req, res) => {
  try {
    await restoreShoppingItems();
    res.status(204).send();
  } catch (error) {
    console.error("Visszaállítás sikertelen:", error);
    res.status(500).json({ error: "Nem sikerült visszaállítani a tételeket" });
  }
});

app.post("/api/shopping-list/custom", async (req, res) => {
  const name = String(req.body.name ?? "").trim();
  if (!name) {
    res.status(400).json({ error: "Add meg a tétel nevét" });
    return;
  }
  try {
    res.status(201).json(await addCustomItem(name));
  } catch (error) {
    console.error("Saját tétel mentése sikertelen:", error);
    res.status(500).json({ error: "Nem sikerült menteni a tételt" });
  }
});

app.delete("/api/shopping-list/custom/:id", async (req, res) => {
  try {
    await deleteCustomItem(Number(req.params.id));
    res.status(204).send();
  } catch (error) {
    console.error("Saját tétel törlése sikertelen:", error);
    res.status(500).json({ error: "Nem sikerült törölni a tételt" });
  }
});

app.put("/api/shopping-list/order", async (req, res) => {
  try {
    await saveShoppingOrder(req.body.items ?? []);
    res.status(204).send();
  } catch (error) {
    console.error("Sorrend mentése sikertelen:", error);
    res.status(500).json({ error: "Nem sikerült menteni a sorrendet" });
  }
});

const clientDir = path.resolve("../client/dist");
if (fs.existsSync(clientDir)) {
  app.use(express.static(clientDir));
  app.use((_req, res) => {
    res.sendFile(path.join(clientDir, "index.html"));
  });
}

app.listen(port, "0.0.0.0", () => {
  console.log(`Szerver fut: http://localhost:${port}`);
});

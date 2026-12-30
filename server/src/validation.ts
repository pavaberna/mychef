import { z } from "zod";

const MAX_ID = 2147483647;

const idSchema = z.coerce
  .number("Hibás azonosító")
  .int("Hibás azonosító")
  .positive("Hibás azonosító")
  .max(MAX_ID, "Hibás azonosító");

const quantitySchema = z.preprocess((value) => {
  if (value === undefined || value === "") return null;
  return typeof value === "string" ? Number(value) : value;
}, z.number("Hibás mennyiség").min(0, "A mennyiség nem lehet negatív").max(1_000_000, "Túl nagy mennyiség").nullable());

const unitSchema = z
  .string("Hibás mértékegység")
  .trim()
  .max(20, "A mértékegység legfeljebb 20 karakter lehet")
  .nullish()
  .transform((unit) => unit || null);

const sourceUrlSchema = z
  .string("Hibás link")
  .trim()
  .max(2000, "Túl hosszú link")
  .default("")
  .transform((value, context) => {
    if (!value) return null;
    if (URL.canParse(value)) {
      const url = new URL(value);
      if (url.protocol === "http:" || url.protocol === "https:")
        return url.href;
    }
    context.addIssue({
      code: "custom",
      message: "Hibás link (http:// vagy https://)",
    });
    return z.NEVER;
  });

const ingredientsSchema = z
  .array(
    z.object(
      {
        name: z
          .string("Hibás hozzávaló")
          .trim()
          .toLowerCase()
          .max(200, "Egy hozzávaló neve legfeljebb 200 karakter lehet"),
        quantity: quantitySchema,
        unit: unitSchema,
      },
      "Hibás hozzávaló",
    ),
    "Hibás hozzávalólista",
  )
  .max(200, "Egy receptben legfeljebb 200 hozzávaló lehet")
  .transform((items) => items.filter((item) => item.name));

const recipeSchema = z.object({
  name: z
    .string("A recept neve kötelező")
    .trim()
    .min(1, "A recept neve kötelező")
    .max(200, "A recept neve legfeljebb 200 karakter lehet"),
  description: z
    .string("Hibás leírás")
    .trim()
    .max(20_000, "A leírás legfeljebb 20 000 karakter lehet")
    .default("")
    .transform((text) => text || null),
  sourceUrl: sourceUrlSchema,
  // A kép miatt az űrlap multipart, ezért a lista JSON szövegként érkezik.
  ingredients: z
    .string("Hibás hozzávalólista")
    .default("[]")
    .transform((text, context) => {
      try {
        return JSON.parse(text) as unknown;
      } catch {
        context.addIssue({ code: "custom", message: "Hibás hozzávalólista" });
        return z.NEVER;
      }
    })
    .pipe(ingredientsSchema),
  removeImage: z
    .string("Hibás kérés")
    .optional()
    .transform((value) => value === "true"),
});

const customItemSchema = z.object(
  {
    name: z
      .string("Add meg a tétel nevét")
      .trim()
      .min(1, "Add meg a tétel nevét")
      .max(200, "A tétel neve legfeljebb 200 karakter lehet"),
    quantity: quantitySchema,
    unit: unitSchema,
  },
  "Hibás kérés",
);

const amountSchema = z.object(
  { quantity: quantitySchema, unit: unitSchema },
  "Hibás kérés",
);

const unitNameSchema = z.object(
  {
    name: z
      .string("A mértékegység neve 1–20 karakter lehet")
      .trim()
      .toLowerCase()
      .min(1, "A mértékegység neve 1–20 karakter lehet")
      .max(20, "A mértékegység neve 1–20 karakter lehet"),
  },
  "Hibás kérés",
);

const dateSchema = z.iso
  .date("Hibás dátum")
  .refine((date) => date >= "2000-01-01", "Hibás dátum");

const planDateSchema = z.object(
  { planDate: dateSchema.nullable() },
  "Hibás kérés",
);

const orderSchema = z.object(
  {
    items: z
      .array(
        z.object(
          {
            type: z.enum(["ingredient", "custom"], "Hibás tétel"),
            id: idSchema,
          },
          "Hibás tétel",
        ),
        "Hibás sorrend",
      )
      .max(2000, "Túl sok tétel"),
  },
  "Hibás kérés",
);

export type RecipeInput = z.infer<typeof recipeSchema>;
export type RecipeIngredientInput = RecipeInput["ingredients"][number];
export type OrderItem = z.infer<typeof orderSchema>["items"][number];

export const parseId = (value: unknown) => idSchema.parse(value);
export const parseRecipe = (body: unknown) => recipeSchema.parse(body ?? {});
export const parseCustomItem = (body: unknown) => customItemSchema.parse(body);
export const parseAmount = (body: unknown) => amountSchema.parse(body);
export const parseUnitName = (body: unknown) => unitNameSchema.parse(body).name;
export const parseDate = (value: unknown) => dateSchema.parse(value);
export const parsePlanDate = (body: unknown) =>
  planDateSchema.parse(body).planDate;
export const parseOrder = (body: unknown) => orderSchema.parse(body).items;

const credentialSchema = z.object(
  {
    credential: z
      .string("Hibás kérés")
      .min(1, "Hibás kérés")
      .max(5000, "Hibás kérés"),
  },
  "Hibás kérés",
);
export const parseCredential = (body: unknown) =>
  credentialSchema.parse(body).credential;

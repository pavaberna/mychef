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

const groupSchema = z.string("Hibás tétel").max(20, "Hibás tétel");

const boughtSchema = z.object(
  {
    type: z.enum(["ingredient", "custom"], "Hibás tétel"),
    id: idSchema,
    group: groupSchema,
    quantity: quantitySchema,
    unit: unitSchema,
    bought: z.boolean("Hibás kérés"),
  },
  "Hibás kérés",
);

export type BoughtInput = z.infer<typeof boughtSchema>;
export type RecipeInput = z.infer<typeof recipeSchema>;
export type RecipeIngredientInput = RecipeInput["ingredients"][number];
export type OrderItem = z.infer<typeof orderSchema>["items"][number];

export const parseId = (value: unknown) => idSchema.parse(value);
export const parseRecipe = (body: unknown) => recipeSchema.parse(body ?? {});
export const parseCustomItem = (body: unknown) => customItemSchema.parse(body);
export const parseGroup = (value: unknown) => groupSchema.parse(value);
export const parseBought = (body: unknown) => boughtSchema.parse(body);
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

const householdNameSchema = z
  .string("A háztartás neve kötelező")
  .trim()
  .min(1, "A háztartás neve kötelező")
  .max(60, "A háztartás neve legfeljebb 60 karakter lehet");

const householdSchema = z.union(
  [z.strictObject({ id: idSchema }), z.strictObject({ new: z.literal(true) })],
  "Válassz háztartást",
);
export type HouseholdChoice = z.infer<typeof householdSchema>;

const emailSchema = z
  .string("Hibás e-mail-cím")
  .trim()
  .toLowerCase()
  .max(254, "Hibás e-mail-cím")
  .pipe(z.email("Hibás e-mail-cím"));

const memberSchema = z.object({ email: emailSchema }, "Hibás kérés");
export const parseEmail = (body: unknown) => memberSchema.parse(body).email;

const newUserSchema = z.object(
  { email: emailSchema, household: householdSchema },
  "Hibás kérés",
);
export const parseNewUser = (body: unknown) => newUserSchema.parse(body);

const inviteLimitSchema = z.object(
  {
    limit: z
      .number("Hibás tagkeret")
      .int("Hibás tagkeret")
      .min(0, "Hibás tagkeret")
      .max(20, "A tagkeret legfeljebb 20 lehet"),
  },
  "Hibás kérés",
);
export const parseInviteLimit = (body: unknown) =>
  inviteLimitSchema.parse(body).limit;

const householdChoiceSchema = z.object(
  { household: householdSchema },
  "Hibás kérés",
);
export const parseHousehold = (body: unknown) =>
  householdChoiceSchema.parse(body).household;

const householdRenameSchema = z.object(
  { name: householdNameSchema },
  "Hibás kérés",
);
export const parseHouseholdName = (body: unknown) =>
  householdRenameSchema.parse(body).name;

const activeSchema = z.object(
  { active: z.boolean("Hibás kérés") },
  "Hibás kérés",
);
export const parseActive = (body: unknown) => activeSchema.parse(body).active;

const registrationSchema = z.object(
  { open: z.boolean("Hibás kérés") },
  "Hibás kérés",
);
export const parseRegistration = (body: unknown) =>
  registrationSchema.parse(body).open;

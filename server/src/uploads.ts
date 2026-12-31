import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import sharp from "sharp";
import { HttpError } from "./errors";

export const uploadsDir = path.resolve(process.env.UPLOADS_DIR ?? "uploads");

const MAX_UPLOAD_MB = 25;
const MAX_SIZE = 1600;
const MAX_PIXELS = 120_000_000;

const IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
];
const WRONG_TYPE = "Csak JPG, PNG, WEBP, AVIF vagy GIF kép tölthető fel";

sharp.block({ operation: ["VipsForeignLoad"] });
sharp.unblock({
  operation: [
    "VipsForeignLoadJpeg",
    "VipsForeignLoadPng",
    "VipsForeignLoadWebp",
    "VipsForeignLoadHeif",
    "VipsForeignLoadNsgif",
  ],
});
sharp.cache(false);

export const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (IMAGE_TYPES.includes(file.mimetype)) cb(null, true);
    else cb(new HttpError(400, WRONG_TYPE));
  },
}).single("image");

export const TOO_LARGE = `A kép legfeljebb ${MAX_UPLOAD_MB} MB lehet`;

export type SavedImage = { path: string; bytes: number };

let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>) {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
}

export async function saveImage(input: Buffer): Promise<SavedImage> {
  let output: Buffer;
  try {
    output = await inTurn(() =>
      sharp(input, { limitInputPixels: MAX_PIXELS, failOn: "error" })
        .autoOrient()
        .resize({
          width: MAX_SIZE,
          height: MAX_SIZE,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 80 })
        .toBuffer(),
    );
  } catch {
    throw new HttpError(
      400,
      `Ez a kép nem olvasható vagy túl nagy felbontású. ${WRONG_TYPE}`,
    );
  }
  const name = `${randomUUID()}.webp`;
  await fs.promises.writeFile(path.join(uploadsDir, name), output);
  return { path: `/uploads/${name}`, bytes: output.length };
}

const toFile = (imagePath: string) =>
  path.join(uploadsDir, path.basename(imagePath));

export function readImage(imagePath: string) {
  return fs.promises.readFile(toFile(imagePath));
}

export function deleteImage(imagePath: string | null | undefined) {
  if (!imagePath) return;
  fs.rm(toFile(imagePath), { force: true }, (error) => {
    if (error) console.error("Kép törlése sikertelen:", error);
  });
}

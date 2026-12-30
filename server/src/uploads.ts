import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import { HttpError } from "./errors";

export const uploadsDir = path.resolve(process.env.UPLOADS_DIR ?? "uploads");

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/avif": ".avif",
  "image/gif": ".gif",
};

export const uploadImage = multer({
  storage: multer.diskStorage({
    destination: uploadsDir,
    filename: (_req, file, cb) => {
      cb(null, randomUUID() + IMAGE_TYPES[file.mimetype]);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (IMAGE_TYPES[file.mimetype]) {
      cb(null, true);
    } else {
      cb(
        new HttpError(
          400,
          "Csak JPG, PNG, WEBP, AVIF vagy GIF kép tölthető fel",
        ),
      );
    }
  },
}).single("image");

export function deleteImage(imagePath: string | null | undefined) {
  if (!imagePath) return;
  fs.rm(
    path.join(uploadsDir, path.basename(imagePath)),
    { force: true },
    (error) => {
      if (error) console.error("Kép törlése sikertelen:", error);
    },
  );
}

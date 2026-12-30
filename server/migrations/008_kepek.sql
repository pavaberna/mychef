-- A recept képének mérete bájtban, a háztartás tárhelykorlátjához.
-- 0 = a kép még a régi formátumban van, a szerver induláskor átalakítja.
ALTER TABLE recipes ADD COLUMN image_bytes INTEGER NOT NULL DEFAULT 0;

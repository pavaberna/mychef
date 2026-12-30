-- Az alap táblák. Az IF NOT EXISTS miatt a korábban (init.sql-lel) létrehozott
-- adatbázison is lefuthat: ami már megvan, ahhoz nem nyúl.
CREATE TABLE IF NOT EXISTS recipes (
    id         SERIAL PRIMARY KEY,
    name       TEXT NOT NULL,
    description TEXT,
    image_path TEXT,
    source_url TEXT,
    preview_title TEXT,
    preview_image TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ingredients (
    id       SERIAL PRIMARY KEY,
    name     TEXT NOT NULL UNIQUE,
    category TEXT
);

CREATE TABLE IF NOT EXISTS recipe_ingredients (
    id            SERIAL PRIMARY KEY,
    recipe_id     INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
    ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
    quantity      NUMERIC(10, 2),
    unit          TEXT,
    position      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS meal_plan (
    id        SERIAL PRIMARY KEY,
    recipe_id INTEGER NOT NULL UNIQUE REFERENCES recipes(id) ON DELETE CASCADE,
    plan_date DATE
);

CREATE TABLE IF NOT EXISTS shopping_removed (
    ingredient_id INTEGER PRIMARY KEY REFERENCES ingredients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS shopping_custom (
    id       SERIAL PRIMARY KEY,
    name     TEXT NOT NULL,
    quantity NUMERIC(10, 2),
    unit     TEXT,
    position INTEGER
);

CREATE TABLE IF NOT EXISTS shopping_order (
    ingredient_id INTEGER PRIMARY KEY REFERENCES ingredients(id) ON DELETE CASCADE,
    position      INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS custom_units (
    name TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS shopping_adjustment (
    ingredient_id INTEGER NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
    unit_group    TEXT NOT NULL,
    amount        NUMERIC(12, 2) NOT NULL,
    PRIMARY KEY (ingredient_id, unit_group)
);

-- Régebbi adatbázisokból hiányozhatnak ezek az oszlopok.
ALTER TABLE recipes
    ADD COLUMN IF NOT EXISTS source_url TEXT,
    ADD COLUMN IF NOT EXISTS preview_title TEXT,
    ADD COLUMN IF NOT EXISTS preview_image TEXT;

ALTER TABLE shopping_custom
    ADD COLUMN IF NOT EXISTS quantity NUMERIC(10, 2),
    ADD COLUMN IF NOT EXISTS unit TEXT;

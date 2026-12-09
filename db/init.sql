CREATE TABLE recipes (
    id         SERIAL PRIMARY KEY,
    name       TEXT NOT NULL,
    description TEXT,
    image_path TEXT,
    source_url TEXT,
    preview_title TEXT,
    preview_image TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE ingredients (
    id       SERIAL PRIMARY KEY,
    name     TEXT NOT NULL UNIQUE,
    category TEXT
);

CREATE TABLE recipe_ingredients (
    id            SERIAL PRIMARY KEY,
    recipe_id     INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
    ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
    quantity      NUMERIC(10, 2),
    unit          TEXT,
    position      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE meal_plan (
    id        SERIAL PRIMARY KEY,
    recipe_id INTEGER NOT NULL UNIQUE REFERENCES recipes(id) ON DELETE CASCADE,
    plan_date DATE
);


CREATE TABLE shopping_removed (
    ingredient_id INTEGER PRIMARY KEY REFERENCES ingredients(id) ON DELETE CASCADE
);

CREATE TABLE shopping_custom (
    id       SERIAL PRIMARY KEY,
    name     TEXT NOT NULL,
    quantity NUMERIC(10, 2),
    unit     TEXT,
    position INTEGER
);

CREATE TABLE shopping_order (
    ingredient_id INTEGER PRIMARY KEY REFERENCES ingredients(id) ON DELETE CASCADE,
    position      INTEGER NOT NULL
);

CREATE TABLE custom_units (
    name TEXT PRIMARY KEY
);

CREATE TABLE shopping_adjustment (
    ingredient_id INTEGER NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
    unit_group    TEXT NOT NULL,
    amount        NUMERIC(12, 2) NOT NULL,
    PRIMARY KEY (ingredient_id, unit_group)
);

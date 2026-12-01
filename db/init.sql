CREATE TABLE recipes (
    id         SERIAL PRIMARY KEY,
    name       TEXT NOT NULL,
    description TEXT,
    image_path TEXT,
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
    plan_date DATE NOT NULL,
    meal      TEXT NOT NULL DEFAULT 'ebéd'
              CHECK (meal IN ('reggeli', 'ebéd', 'vacsora')),
    recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE
);

CREATE INDEX idx_meal_plan_date ON meal_plan(plan_date);

CREATE TABLE cook_log (
    id        SERIAL PRIMARY KEY,
    recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
    cooked_on DATE NOT NULL,
    UNIQUE (recipe_id, cooked_on)
);

ALTER TABLE shopping_adjustment
    ADD COLUMN own_amount NUMERIC(12, 2) NOT NULL DEFAULT 0;

UPDATE shopping_adjustment SET own_amount = greatest(amount, 0);

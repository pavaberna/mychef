-- Melyik receptet melyik napon főztük meg.
CREATE TABLE cook_log (
    id        SERIAL PRIMARY KEY,
    recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
    cooked_on DATE NOT NULL,
    UNIQUE (recipe_id, cooked_on)
);

-- Az amount (eltérés a receptekből számolt mennyiségtől) mekkora részét adta
-- hozzá a felhasználó saját tételként. Ez marad a listán, ha a recept lekerül róla.
ALTER TABLE shopping_adjustment
    ADD COLUMN own_amount NUMERIC(12, 2) NOT NULL DEFAULT 0;

-- A régi soroknál ez már nem deríthető ki, ezért semmit sem veszünk el a listáról.
UPDATE shopping_adjustment SET own_amount = greatest(amount, 0);

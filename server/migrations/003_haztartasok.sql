-- Minden adat egy háztartáshoz tartozik. A szétválasztást maga az adatbázis
-- kényszeríti ki (Row Level Security): a szerver minden kapcsolatnál megadja,
-- melyik háztartás nevében dolgozik, és csak annak a sorait láthatja.

CREATE TABLE households (
    id         SERIAL PRIMARY KEY,
    name       TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Az eddigi adatok ehhez az első háztartáshoz kerülnek.
INSERT INTO households (id, name) VALUES (1, 'Első háztartás');
SELECT setval('households_id_seq', 1);

-- Ha nincs beállítva háztartás, NULL: ilyenkor semmi sem látszik és nem is menthető.
CREATE FUNCTION current_household() RETURNS INTEGER
LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('app.household_id', true), '')::integer $$;

DO $$
DECLARE
    table_name TEXT;
BEGIN
    FOREACH table_name IN ARRAY ARRAY[
        'recipes', 'ingredients', 'recipe_ingredients', 'meal_plan', 'cook_log',
        'custom_units', 'shopping_removed', 'shopping_custom', 'shopping_order',
        'shopping_adjustment'
    ] LOOP
        -- A meglévő sorok az 1-es háztartást kapják, az újak majd az aktuálisat.
        EXECUTE format(
            'ALTER TABLE %I ADD COLUMN household_id INTEGER NOT NULL DEFAULT 1
             REFERENCES households(id) ON DELETE CASCADE', table_name);
        EXECUTE format(
            'ALTER TABLE %I ALTER COLUMN household_id SET DEFAULT current_household()',
            table_name);
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
        EXECUTE format(
            'CREATE POLICY own_household ON %I
             USING (household_id = (SELECT current_household()))
             WITH CHECK (household_id = (SELECT current_household()))', table_name);
    END LOOP;
END $$;

ALTER TABLE households ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_household ON households FOR SELECT
    USING (id = (SELECT current_household()));

-- Az egyediség háztartáson belül értendő: a "liszt" mindenkinél szerepelhet.
ALTER TABLE recipes ADD UNIQUE (household_id, id);
ALTER TABLE ingredients
    ADD UNIQUE (household_id, id),
    DROP CONSTRAINT ingredients_name_key,
    ADD UNIQUE (household_id, name);
ALTER TABLE custom_units
    DROP CONSTRAINT custom_units_pkey,
    ADD PRIMARY KEY (household_id, name);
ALTER TABLE meal_plan
    DROP CONSTRAINT meal_plan_recipe_id_key,
    ADD UNIQUE (household_id, recipe_id);
ALTER TABLE cook_log
    DROP CONSTRAINT cook_log_recipe_id_cooked_on_key,
    ADD UNIQUE (household_id, recipe_id, cooked_on);
ALTER TABLE shopping_removed
    DROP CONSTRAINT shopping_removed_pkey,
    ADD PRIMARY KEY (household_id, ingredient_id);
ALTER TABLE shopping_order
    DROP CONSTRAINT shopping_order_pkey,
    ADD PRIMARY KEY (household_id, ingredient_id);
ALTER TABLE shopping_adjustment
    DROP CONSTRAINT shopping_adjustment_pkey,
    ADD PRIMARY KEY (household_id, ingredient_id, unit_group);

-- Az idegen kulcsok ellenőrzésére a soronkénti szűrés nem vonatkozik, ezért a
-- háztartás is a kulcs része: más háztartás receptjére nem lehet hivatkozni.
ALTER TABLE recipe_ingredients
    DROP CONSTRAINT recipe_ingredients_recipe_id_fkey,
    DROP CONSTRAINT recipe_ingredients_ingredient_id_fkey,
    ADD FOREIGN KEY (household_id, recipe_id)
        REFERENCES recipes (household_id, id) ON DELETE CASCADE,
    -- Késleltetett, hogy egy háztartás törlésekor ne számítson a sorrend.
    ADD FOREIGN KEY (household_id, ingredient_id)
        REFERENCES ingredients (household_id, id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE meal_plan
    DROP CONSTRAINT meal_plan_recipe_id_fkey,
    ADD FOREIGN KEY (household_id, recipe_id)
        REFERENCES recipes (household_id, id) ON DELETE CASCADE;
ALTER TABLE cook_log
    DROP CONSTRAINT cook_log_recipe_id_fkey,
    ADD FOREIGN KEY (household_id, recipe_id)
        REFERENCES recipes (household_id, id) ON DELETE CASCADE;
ALTER TABLE shopping_removed
    DROP CONSTRAINT shopping_removed_ingredient_id_fkey,
    ADD FOREIGN KEY (household_id, ingredient_id)
        REFERENCES ingredients (household_id, id) ON DELETE CASCADE;
ALTER TABLE shopping_order
    DROP CONSTRAINT shopping_order_ingredient_id_fkey,
    ADD FOREIGN KEY (household_id, ingredient_id)
        REFERENCES ingredients (household_id, id) ON DELETE CASCADE;
ALTER TABLE shopping_adjustment
    DROP CONSTRAINT shopping_adjustment_ingredient_id_fkey,
    ADD FOREIGN KEY (household_id, ingredient_id)
        REFERENCES ingredients (household_id, id) ON DELETE CASCADE;

CREATE INDEX ON recipe_ingredients (household_id, recipe_id);
CREATE INDEX ON recipe_ingredients (household_id, ingredient_id);
CREATE INDEX ON shopping_custom (household_id);

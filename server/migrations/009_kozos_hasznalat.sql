ALTER TABLE households ADD COLUMN version INTEGER NOT NULL DEFAULT 0;

CREATE TABLE shopping_bought (
    household_id  INTEGER NOT NULL DEFAULT current_household()
        REFERENCES households(id) ON DELETE CASCADE,
    ingredient_id INTEGER NOT NULL,
    unit_group    TEXT NOT NULL,
    amount        NUMERIC(12, 2),
    PRIMARY KEY (household_id, ingredient_id, unit_group),
    FOREIGN KEY (household_id, ingredient_id)
        REFERENCES ingredients (household_id, id) ON DELETE CASCADE
);
ALTER TABLE shopping_bought ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_household ON shopping_bought
    USING (household_id = (SELECT current_household()))
    WITH CHECK (household_id = (SELECT current_household()));

ALTER TABLE shopping_custom ADD COLUMN bought BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE shopping_removed ADD COLUMN unit_group TEXT;
CREATE TEMPORARY TABLE old_removed ON COMMIT DROP AS
    SELECT household_id, ingredient_id FROM shopping_removed;
DELETE FROM shopping_removed;
ALTER TABLE shopping_removed
    ALTER COLUMN unit_group SET NOT NULL,
    DROP CONSTRAINT shopping_removed_pkey,
    ADD PRIMARY KEY (household_id, ingredient_id, unit_group);
INSERT INTO shopping_removed (household_id, ingredient_id, unit_group)
SELECT DISTINCT o.household_id, o.ingredient_id,
    CASE
        WHEN ri.quantity IS NULL OR ri.unit IN ('mk', 'tk', 'ek') THEN ''
        WHEN ri.unit IN ('g', 'dkg', 'kg') THEN 'tömeg'
        WHEN ri.unit IN ('ml', 'dl', 'l') THEN 'térfogat'
        ELSE coalesce(ri.unit, '')
    END
FROM old_removed o
JOIN recipe_ingredients ri
    ON ri.household_id = o.household_id AND ri.ingredient_id = o.ingredient_id;

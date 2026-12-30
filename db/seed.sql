-- Az első háztartásba tölt, a szerver korlátozott jogú felhasználójaként.
SET app.household_id = '1';
SET ROLE mychef_app;

INSERT INTO ingredients (name) VALUES
    ('liszt'), ('tej'), ('tojás'), ('cukor'), ('szódavíz'), ('só'),
    ('csirkecomb'), ('vöröshagyma'), ('pirospaprika'), ('tejföl'),
    ('burgonya'), ('kolbász'), ('vaj'),
    ('spagetti'), ('darált hús'), ('paradicsompüré'), ('olívaolaj')
ON CONFLICT DO NOTHING;

WITH recipe AS (
    INSERT INTO recipes (name, description) VALUES (
        'Palacsinta',
        'A lisztet a tojással és a tej felével csomómentesre keverjük, majd hozzáadjuk a maradék tejet, a szódavizet, a cukrot és a sót. Fél órát pihentetjük, aztán forró serpenyőben vékonyra kisütjük.'
    ) RETURNING id
)
INSERT INTO recipe_ingredients (recipe_id, ingredient_id, quantity, unit, position)
SELECT recipe.id, ingredients.id, rows.quantity, rows.unit, rows.position
FROM recipe
CROSS JOIN (VALUES
    ('liszt', 200, 'g', 0),
    ('tej', 5, 'dl', 1),
    ('tojás', 2, 'db', 2),
    ('cukor', 1, 'ek', 3),
    ('szódavíz', 1, 'dl', 4),
    ('só', 1, 'mk', 5)
) AS rows (name, quantity, unit, position)
JOIN ingredients ON ingredients.name = rows.name;

WITH recipe AS (
    INSERT INTO recipes (name, description) VALUES (
        'Paprikás csirke',
        'A hagymát olajon üvegesre pároljuk, lehúzzuk a tűzről és megszórjuk a pirospaprikával. Hozzáadjuk a csirkét, sózzuk, kevés vízzel puhára pároljuk. A tejfölt elkeverjük a liszttel, ezzel sűrítjük a szaftot. Nokedlivel tálaljuk.'
    ) RETURNING id
)
INSERT INTO recipe_ingredients (recipe_id, ingredient_id, quantity, unit, position)
SELECT recipe.id, ingredients.id, rows.quantity, rows.unit, rows.position
FROM recipe
CROSS JOIN (VALUES
    ('csirkecomb', 1, 'kg', 0),
    ('vöröshagyma', 2, 'db', 1),
    ('pirospaprika', 2, 'ek', 2),
    ('tejföl', 200, 'g', 3),
    ('liszt', 3, 'dkg', 4),
    ('só', 1, 'tk', 5)
) AS rows (name, quantity, unit, position)
JOIN ingredients ON ingredients.name = rows.name;

WITH recipe AS (
    INSERT INTO recipes (name, description) VALUES (
        'Rakott krumpli',
        'A burgonyát és a tojást héjában megfőzzük, meghámozzuk és felkarikázzuk. Vajazott tálba rétegezzük a burgonyát, a tojást és a kolbászt, minden réteget megkenünk tejföllel. 180 fokon kb. 40 percig sütjük.'
    ) RETURNING id
)
INSERT INTO recipe_ingredients (recipe_id, ingredient_id, quantity, unit, position)
SELECT recipe.id, ingredients.id, rows.quantity, rows.unit, rows.position
FROM recipe
CROSS JOIN (VALUES
    ('burgonya', 1, 'kg', 0),
    ('tojás', 6, 'db', 1),
    ('kolbász', 20, 'dkg', 2),
    ('tejföl', 400, 'g', 3),
    ('vaj', 5, 'dkg', 4),
    ('só', 1, 'tk', 5)
) AS rows (name, quantity, unit, position)
JOIN ingredients ON ingredients.name = rows.name;

WITH recipe AS (
    INSERT INTO recipes (name, description) VALUES (
        'Bolognai spagetti',
        'A hagymát olívaolajon megdinszteljük, hozzáadjuk a darált húst és fehéredésig pirítjuk. Felöntjük a paradicsompürével, sózzuk, és lassú tűzön 20 percig főzzük. A spagettit sós vízben kifőzzük, és a szósszal tálaljuk.'
    ) RETURNING id
)
INSERT INTO recipe_ingredients (recipe_id, ingredient_id, quantity, unit, position)
SELECT recipe.id, ingredients.id, rows.quantity, rows.unit, rows.position
FROM recipe
CROSS JOIN (VALUES
    ('spagetti', 50, 'dkg', 0),
    ('darált hús', 0.5, 'kg', 1),
    ('paradicsompüré', 5, 'dl', 2),
    ('vöröshagyma', 1, 'db', 3),
    ('olívaolaj', 2, 'ek', 4),
    ('só', 1, 'tk', 5)
) AS rows (name, quantity, unit, position)
JOIN ingredients ON ingredients.name = rows.name;

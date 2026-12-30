-- Felhasználók és belépések. Ezek nem egy háztartáshoz tartozó adatok, ezért
-- csak a belépést kezelő kód láthatja őket (app.scope = 'auth').

CREATE FUNCTION is_auth_scope() RETURNS BOOLEAN
LANGUAGE sql STABLE
AS $$ SELECT coalesce(current_setting('app.scope', true), '') = 'auth' $$;

CREATE TABLE users (
    id           SERIAL PRIMARY KEY,
    -- Szándékosan nincs CASCADE: háztartást csak felhasználók nélkül lehet törölni.
    household_id INTEGER NOT NULL REFERENCES households(id),
    email        TEXT NOT NULL,
    -- Egységes alak az összehasonlításhoz (kisbetű, Gmailnél pontok nélkül).
    email_key    TEXT NOT NULL UNIQUE,
    name         TEXT,
    picture      TEXT,
    is_admin     BOOLEAN NOT NULL DEFAULT false,
    active       BOOLEAN NOT NULL DEFAULT true,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_login_at TIMESTAMPTZ
);
CREATE INDEX ON users (household_id);

-- Mivel léphet be a felhasználó. Külön tábla, hogy később más belépési mód is
-- kerülhessen a Google mellé. A subject a szolgáltató állandó azonosítója.
CREATE TABLE user_identities (
    provider TEXT NOT NULL,
    subject  TEXT NOT NULL,
    user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (provider, subject),
    UNIQUE (user_id, provider)
);

-- A belépési kódnak csak a lenyomatát tároljuk, így az adatbázisból kiolvasva
-- senki nevében nem lehet belépni.
CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX ON sessions (user_id);
CREATE INDEX ON sessions (expires_at);

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY auth_only ON users USING (is_auth_scope()) WITH CHECK (is_auth_scope());
CREATE POLICY auth_only ON user_identities USING (is_auth_scope()) WITH CHECK (is_auth_scope());
CREATE POLICY auth_only ON sessions USING (is_auth_scope()) WITH CHECK (is_auth_scope());

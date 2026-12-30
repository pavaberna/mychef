-- Az admin oldal. A háztartásokat az a kód kezeli, amelyik a belépést is.
CREATE POLICY auth_manage ON households
    USING (is_auth_scope()) WITH CHECK (is_auth_scope());

-- Beállítások: mindig pontosan egy sor.
CREATE TABLE app_settings (
    id                BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
    registration_open BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO app_settings DEFAULT VALUES;

-- Hozzáférési kérelmek. Google-fiókonként egy lehet; az elutasított is megmarad,
-- hogy ugyanaz a fiók ne kérhesse újra és újra.
CREATE TABLE access_requests (
    id         SERIAL PRIMARY KEY,
    provider   TEXT NOT NULL,
    subject    TEXT NOT NULL,
    email      TEXT NOT NULL,
    email_key  TEXT NOT NULL,
    name       TEXT,
    rejected   BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (provider, subject)
);

ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE access_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY auth_only ON app_settings USING (is_auth_scope()) WITH CHECK (is_auth_scope());
CREATE POLICY auth_only ON access_requests USING (is_auth_scope()) WITH CHECK (is_auth_scope());

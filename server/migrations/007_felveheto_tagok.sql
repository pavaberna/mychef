-- A keret mostantól azt jelenti, hány embert vehet fel a kezelő maga mellé
-- (ő maga nem számít bele). Alapból egyet.
ALTER TABLE households DROP CONSTRAINT households_member_limit_check;
ALTER TABLE households RENAME COLUMN member_limit TO invite_limit;
UPDATE households SET invite_limit = greatest(1, invite_limit - 1);
ALTER TABLE households ADD CHECK (invite_limit BETWEEN 0 AND 20);

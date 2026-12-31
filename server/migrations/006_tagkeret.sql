ALTER TABLE households
    ADD COLUMN member_limit INTEGER NOT NULL DEFAULT 1
        CHECK (member_limit BETWEEN 1 AND 20),
    ADD COLUMN setup_done BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE users ADD COLUMN is_owner BOOLEAN NOT NULL DEFAULT false;

UPDATE users SET is_owner = true WHERE id IN (
    SELECT DISTINCT ON (household_id) id FROM users
    ORDER BY household_id, is_admin DESC, id
);
CREATE UNIQUE INDEX users_one_owner ON users (household_id) WHERE is_owner;

UPDATE households h SET
    member_limit = least(20, greatest(1,
        (SELECT count(*) FROM users WHERE household_id = h.id))),
    setup_done = EXISTS (
        SELECT 1 FROM users
        WHERE household_id = h.id AND last_login_at IS NOT NULL
    );

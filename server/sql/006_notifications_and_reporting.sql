CREATE UNIQUE INDEX IF NOT EXISTS users_gym_id_id_unique ON users(gym_id,id);
CREATE TABLE IF NOT EXISTS notifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 gym_id uuid NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 user_id uuid,
 title text NOT NULL CHECK(length(title) BETWEEN 2 AND 140),
 body text NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
 kind text NOT NULL DEFAULT 'info' CHECK(kind IN ('info','success','warning','danger')),
 read_at timestamptz,
 created_by uuid REFERENCES users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT notifications_user_same_gym_fk FOREIGN KEY (gym_id,user_id) REFERENCES users(gym_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS notifications_gym_user_date_idx ON notifications(gym_id,user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS memberships_gym_end_date_idx ON memberships(gym_id,ends_on,status);
CREATE INDEX IF NOT EXISTS debts_gym_status_idx ON debts(gym_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS cash_movements_gym_session_idx ON cash_movements(gym_id,cash_session_id,created_at DESC);

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS gyms (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, slug text UNIQUE NOT NULL,
 currency char(3) NOT NULL DEFAULT 'ARS', timezone text NOT NULL DEFAULT 'America/Argentina/Cordoba',
 phone text, address text, settings jsonb NOT NULL DEFAULT '{}'::jsonb,
 status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','closed')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS licenses (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), gym_id uuid NOT NULL UNIQUE REFERENCES gyms(id) ON DELETE CASCADE,
 license_hash text NOT NULL UNIQUE, product text NOT NULL DEFAULT 'GYM_MANAGEMENT', edition text NOT NULL DEFAULT 'STANDARD',
 status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','revoked','expired')),
 issued_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz, activated_at timestamptz,
 max_users integer NOT NULL DEFAULT 25, metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE IF NOT EXISTS users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), gym_id uuid NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 username text NOT NULL, email text, full_name text NOT NULL, password_hash text NOT NULL,
 role text NOT NULL CHECK (role IN ('owner','admin','employee','instructor','student')),
 permissions jsonb NOT NULL DEFAULT '[]'::jsonb, student_id uuid,
 active boolean NOT NULL DEFAULT true, last_login_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(gym_id, username), UNIQUE(gym_id, email)
);
CREATE TABLE IF NOT EXISTS students (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), gym_id uuid NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 member_number text NOT NULL, dni text, full_name text NOT NULL, phone text, email text, birth_date date,
 photo_url text, status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','suspended')),
 portal_user_id uuid REFERENCES users(id) ON DELETE SET NULL, data jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz,
 UNIQUE(gym_id, member_number)
);
CREATE UNIQUE INDEX IF NOT EXISTS students_gym_dni_unique ON students(gym_id,dni) WHERE dni IS NOT NULL AND deleted_at IS NULL;
CREATE TABLE IF NOT EXISTS instructors (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), gym_id uuid NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 full_name text NOT NULL, phone text, email text, active boolean NOT NULL DEFAULT true,
 data jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS plans (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), gym_id uuid NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 name text NOT NULL, price numeric(14,2) NOT NULL CHECK(price>=0), duration_days integer NOT NULL CHECK(duration_days>0),
 description text, active boolean NOT NULL DEFAULT true, data jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS memberships (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), gym_id uuid NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES students(id), plan_id uuid REFERENCES plans(id), starts_on date NOT NULL,
 ends_on date NOT NULL, status text NOT NULL DEFAULT 'active', price numeric(14,2) NOT NULL DEFAULT 0,
 data jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), gym_id uuid NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES students(id), membership_id uuid REFERENCES memberships(id),
 amount numeric(14,2) NOT NULL CHECK(amount>=0), currency char(3) NOT NULL, method text NOT NULL,
 paid_at timestamptz NOT NULL DEFAULT now(), receipt_number text, adjustment numeric(14,2) NOT NULL DEFAULT 0,
 data jsonb NOT NULL DEFAULT '{}'::jsonb, created_by uuid REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS cash_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), gym_id uuid NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 opened_by uuid NOT NULL REFERENCES users(id), closed_by uuid REFERENCES users(id), opened_at timestamptz NOT NULL DEFAULT now(),
 closed_at timestamptz, opening_amount numeric(14,2) NOT NULL DEFAULT 0, expected_amount numeric(14,2),
 counted_amount numeric(14,2), difference numeric(14,2), status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
 data jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_cash_session_per_gym ON cash_sessions(gym_id) WHERE status='open';
CREATE TABLE IF NOT EXISTS cash_movements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), gym_id uuid NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 cash_session_id uuid NOT NULL REFERENCES cash_sessions(id), kind text NOT NULL CHECK(kind IN ('income','expense')),
 amount numeric(14,2) NOT NULL CHECK(amount>0), concept text NOT NULL, payment_id uuid REFERENCES payments(id),
 created_by uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS attendances (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), gym_id uuid NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES students(id), entered_at timestamptz NOT NULL DEFAULT now(), exited_at timestamptz,
 registered_by uuid REFERENCES users(id), data jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_attendance_per_student ON attendances(gym_id,student_id) WHERE exited_at IS NULL;
CREATE TABLE IF NOT EXISTS routines (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), gym_id uuid NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 student_id uuid REFERENCES students(id), instructor_id uuid REFERENCES users(id), title text NOT NULL,
 goal text, starts_on date, ends_on date, content jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS nutrition_plans (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), gym_id uuid NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES students(id), title text NOT NULL, content jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_by uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS progress_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), gym_id uuid NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES students(id), measured_at timestamptz NOT NULL DEFAULT now(),
 metrics jsonb NOT NULL DEFAULT '{}'::jsonb, notes text
);
CREATE TABLE IF NOT EXISTS debts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), gym_id uuid NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES students(id), amount numeric(14,2) NOT NULL CHECK(amount>=0),
 balance numeric(14,2) NOT NULL CHECK(balance>=0), description text, status text NOT NULL DEFAULT 'open',
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS audit_logs (
 id bigserial PRIMARY KEY, gym_id uuid NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 user_id uuid REFERENCES users(id), action text NOT NULL, entity text NOT NULL, entity_id text,
 detail jsonb NOT NULL DEFAULT '{}'::jsonb, ip inet, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_gym_date_idx ON audit_logs(gym_id,created_at DESC);
CREATE INDEX IF NOT EXISTS payments_gym_date_idx ON payments(gym_id,paid_at DESC);
CREATE INDEX IF NOT EXISTS attendance_gym_date_idx ON attendances(gym_id,entered_at DESC);

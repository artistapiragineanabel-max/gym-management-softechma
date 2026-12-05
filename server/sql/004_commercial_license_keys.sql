CREATE TABLE IF NOT EXISTS license_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key_hash text NOT NULL UNIQUE,
  product text NOT NULL DEFAULT 'GYM_MANAGEMENT',
  edition text NOT NULL DEFAULT 'STANDARD' CHECK (edition IN ('STANDARD','PRO','ENTERPRISE')),
  max_users integer NOT NULL DEFAULT 25 CHECK (max_users > 0),
  status text NOT NULL DEFAULT 'issued' CHECK (status IN ('issued','activated','suspended','revoked')),
  notes text,
  expires_at timestamptz,
  activated_at timestamptz,
  activated_gym_id uuid REFERENCES gyms(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS license_keys_status_created_idx ON license_keys(status, created_at DESC);

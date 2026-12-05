-- Fase 9: historial y vencimientos de membresías y cuentas por cobrar.
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;
ALTER TABLE debts ADD COLUMN IF NOT EXISTS membership_id uuid REFERENCES memberships(id) ON DELETE SET NULL;
ALTER TABLE debts ADD COLUMN IF NOT EXISTS due_date date;
ALTER TABLE debts ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS memberships_gym_student_dates_idx ON memberships(gym_id,student_id,starts_on DESC,ends_on);
CREATE INDEX IF NOT EXISTS memberships_gym_status_end_idx ON memberships(gym_id,status,ends_on);
CREATE INDEX IF NOT EXISTS debts_gym_student_status_idx ON debts(gym_id,student_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS debts_gym_due_date_idx ON debts(gym_id,due_date) WHERE status='open';
CREATE UNIQUE INDEX IF NOT EXISTS debts_gym_id_id_uidx
ON debts (gym_id, id);
-- Garantiza que una deuda solo pueda asociarse a una membresía del mismo gimnasio.
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='debts_membership_same_gym_fk') THEN
  ALTER TABLE debts ADD CONSTRAINT debts_membership_same_gym_fk FOREIGN KEY(gym_id,membership_id) REFERENCES memberships(gym_id,id);
 END IF;
END $$;

-- Imputación auditable de pagos totales o parciales a una deuda.
CREATE TABLE IF NOT EXISTS payment_allocations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 gym_id uuid NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 payment_id uuid NOT NULL,
 debt_id uuid NOT NULL,
 amount numeric(14,2) NOT NULL CHECK(amount>0),
 created_by uuid REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT allocation_payment_same_gym_fk FOREIGN KEY(gym_id,payment_id) REFERENCES payments(gym_id,id),
 CONSTRAINT allocation_debt_same_gym_fk FOREIGN KEY(gym_id,debt_id) REFERENCES debts(gym_id,id)
);
CREATE INDEX IF NOT EXISTS payment_allocations_gym_debt_idx ON payment_allocations(gym_id,debt_id,created_at DESC);

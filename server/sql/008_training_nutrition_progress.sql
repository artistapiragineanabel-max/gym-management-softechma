-- Fase 10: rutinas, nutrición y evolución física.
ALTER TABLE nutrition_plans ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE progress_records ADD COLUMN IF NOT EXISTS created_by uuid;
CREATE UNIQUE INDEX IF NOT EXISTS nutrition_plans_gym_id_id_unique ON nutrition_plans(gym_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS progress_records_gym_id_id_unique ON progress_records(gym_id,id);
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='nutrition_created_by_same_gym_fk') THEN
  ALTER TABLE nutrition_plans ADD CONSTRAINT nutrition_created_by_same_gym_fk FOREIGN KEY(gym_id,created_by) REFERENCES users(gym_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='progress_created_by_same_gym_fk') THEN
  ALTER TABLE progress_records ADD CONSTRAINT progress_created_by_same_gym_fk FOREIGN KEY(gym_id,created_by) REFERENCES users(gym_id,id);
 END IF;
END $$;
CREATE INDEX IF NOT EXISTS routines_gym_student_date_idx ON routines(gym_id,student_id,starts_on DESC);
CREATE INDEX IF NOT EXISTS nutrition_gym_student_date_idx ON nutrition_plans(gym_id,student_id,created_at DESC);
CREATE INDEX IF NOT EXISTS progress_gym_student_date_idx ON progress_records(gym_id,student_id,measured_at DESC);

-- Refuerza el aislamiento multi-gimnasio a nivel de PostgreSQL.
-- Las FK compuestas impiden relacionar registros de gimnasios distintos.
CREATE UNIQUE INDEX IF NOT EXISTS users_gym_id_id_unique ON users(gym_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS students_gym_id_id_unique ON students(gym_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS plans_gym_id_id_unique ON plans(gym_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS memberships_gym_id_id_unique ON memberships(gym_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS cash_sessions_gym_id_id_unique ON cash_sessions(gym_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS instructors_gym_id_id_unique ON instructors(gym_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS payments_gym_id_id_unique ON payments(gym_id,id);

DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='memberships_student_same_gym_fk') THEN
  ALTER TABLE memberships ADD CONSTRAINT memberships_student_same_gym_fk FOREIGN KEY(gym_id,student_id) REFERENCES students(gym_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='memberships_plan_same_gym_fk') THEN
  ALTER TABLE memberships ADD CONSTRAINT memberships_plan_same_gym_fk FOREIGN KEY(gym_id,plan_id) REFERENCES plans(gym_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='payments_student_same_gym_fk') THEN
  ALTER TABLE payments ADD CONSTRAINT payments_student_same_gym_fk FOREIGN KEY(gym_id,student_id) REFERENCES students(gym_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='payments_membership_same_gym_fk') THEN
  ALTER TABLE payments ADD CONSTRAINT payments_membership_same_gym_fk FOREIGN KEY(gym_id,membership_id) REFERENCES memberships(gym_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='attendance_student_same_gym_fk') THEN
  ALTER TABLE attendances ADD CONSTRAINT attendance_student_same_gym_fk FOREIGN KEY(gym_id,student_id) REFERENCES students(gym_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='cash_movements_session_same_gym_fk') THEN
  ALTER TABLE cash_movements ADD CONSTRAINT cash_movements_session_same_gym_fk FOREIGN KEY(gym_id,cash_session_id) REFERENCES cash_sessions(gym_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='cash_movements_payment_same_gym_fk') THEN
  ALTER TABLE cash_movements ADD CONSTRAINT cash_movements_payment_same_gym_fk FOREIGN KEY(gym_id,payment_id) REFERENCES payments(gym_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='routines_student_same_gym_fk') THEN
  ALTER TABLE routines ADD CONSTRAINT routines_student_same_gym_fk FOREIGN KEY(gym_id,student_id) REFERENCES students(gym_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='routines_instructor_same_gym_fk') THEN
  ALTER TABLE routines ADD CONSTRAINT routines_instructor_same_gym_fk FOREIGN KEY(gym_id,instructor_id) REFERENCES users(gym_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='cash_session_opened_by_same_gym_fk') THEN
  ALTER TABLE cash_sessions ADD CONSTRAINT cash_session_opened_by_same_gym_fk FOREIGN KEY(gym_id,opened_by) REFERENCES users(gym_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='cash_session_closed_by_same_gym_fk') THEN
  ALTER TABLE cash_sessions ADD CONSTRAINT cash_session_closed_by_same_gym_fk FOREIGN KEY(gym_id,closed_by) REFERENCES users(gym_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='cash_movement_created_by_same_gym_fk') THEN
  ALTER TABLE cash_movements ADD CONSTRAINT cash_movement_created_by_same_gym_fk FOREIGN KEY(gym_id,created_by) REFERENCES users(gym_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='student_portal_user_same_gym_fk') THEN
  ALTER TABLE students ADD CONSTRAINT student_portal_user_same_gym_fk FOREIGN KEY(gym_id,portal_user_id) REFERENCES users(gym_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='nutrition_student_same_gym_fk') THEN
  ALTER TABLE nutrition_plans ADD CONSTRAINT nutrition_student_same_gym_fk FOREIGN KEY(gym_id,student_id) REFERENCES students(gym_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='progress_student_same_gym_fk') THEN
  ALTER TABLE progress_records ADD CONSTRAINT progress_student_same_gym_fk FOREIGN KEY(gym_id,student_id) REFERENCES students(gym_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='debts_student_same_gym_fk') THEN
  ALTER TABLE debts ADD CONSTRAINT debts_student_same_gym_fk FOREIGN KEY(gym_id,student_id) REFERENCES students(gym_id,id);
 END IF;
END $$;

CREATE INDEX IF NOT EXISTS students_gym_status_idx ON students(gym_id,status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS memberships_gym_student_idx ON memberships(gym_id,student_id,ends_on DESC);
CREATE INDEX IF NOT EXISTS debts_gym_student_status_idx ON debts(gym_id,student_id,status);

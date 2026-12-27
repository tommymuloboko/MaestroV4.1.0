-- Station access extension for the existing Maestro PostgreSQL schema.
ALTER TABLE users ADD COLUMN IF NOT EXISTS access_version integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS maestro_access_policy (
  company_id uuid PRIMARY KEY,
  roles jsonb NOT NULL,
  rules text[] NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS maestro_access_users (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  role_key text NOT NULL,
  station_ids uuid[] NOT NULL,
  pin_hash text
);
CREATE TABLE IF NOT EXISTS maestro_access_log (
  id bigserial PRIMARY KEY, happened_at timestamptz NOT NULL DEFAULT now(),
  company_id uuid NOT NULL, station_id uuid, actor_id uuid NOT NULL,
  action text NOT NULL, target text NOT NULL, result text NOT NULL
);
CREATE INDEX IF NOT EXISTS maestro_access_log_company ON maestro_access_log(company_id,id DESC);
CREATE TABLE IF NOT EXISTS maestro_access_attempts (
  station_id uuid PRIMARY KEY, failures integer NOT NULL, expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS maestro_tank_charts(
  tank_id uuid PRIMARY KEY, curve jsonb NOT NULL, initial_mm numeric NOT NULL
);
ALTER TABLE shifts ADD COLUMN IF NOT EXISTS opening_meters jsonb;
CREATE TABLE IF NOT EXISTS maestro_handovers(
  shift_id uuid PRIMARY KEY, next_id uuid UNIQUE NOT NULL, snapshot jsonb NOT NULL, reconciliation jsonb
);
ALTER TABLE maestro_handovers ADD COLUMN IF NOT EXISTS deposit jsonb;
CREATE UNIQUE INDEX IF NOT EXISTS maestro_one_open_shift ON shifts(station_id) WHERE status='open';

CREATE TABLE IF NOT EXISTS maestro_pos_carts(
 station uuid NOT NULL,company uuid NOT NULL,shift uuid NOT NULL,operator_id text NOT NULL,terminal text NOT NULL,
 expires timestamptz NOT NULL,PRIMARY KEY(station,shift,operator_id,terminal));
CREATE TABLE IF NOT EXISTS maestro_pos(
 station uuid NOT NULL,company uuid NOT NULL,shift uuid NOT NULL,ref text NOT NULL,
 recorded timestamptz DEFAULT clock_timestamp(),entry jsonb NOT NULL,PRIMARY KEY(station,shift,ref));
CREATE TABLE IF NOT EXISTS maestro_pos_fuel(station uuid NOT NULL,ticket bigint NOT NULL,ref text NOT NULL,PRIMARY KEY(station,ticket));

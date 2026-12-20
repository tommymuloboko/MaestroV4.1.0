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

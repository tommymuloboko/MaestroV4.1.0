-- Station access extension for the existing Maestro PostgreSQL schema.
-- BEGIN checkout access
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
ALTER TABLE maestro_access_users ADD COLUMN IF NOT EXISTS overrides jsonb NOT NULL DEFAULT '{}';
CREATE TABLE IF NOT EXISTS maestro_access_attempts (
  station_id uuid PRIMARY KEY, failures integer NOT NULL, expires_at timestamptz NOT NULL
);

-- END checkout access
ALTER TABLE maestro_access_users ADD COLUMN IF NOT EXISTS attendant_id uuid;
ALTER TABLE IF EXISTS attendants ADD COLUMN IF NOT EXISTS start_date date,
 ADD COLUMN IF NOT EXISTS profile_notes varchar(250);
ALTER TABLE maestro_access_users ADD COLUMN IF NOT EXISTS attendant_station_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS maestro_employee_attendant ON maestro_access_users(attendant_id)
  WHERE attendant_id IS NOT NULL;
-- The original RFID and enrollment routes read these fields even on older station databases.
ALTER TABLE IF EXISTS rfid_tags ADD COLUMN IF NOT EXISTS deactivated_at timestamptz,
  ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
CREATE TABLE IF NOT EXISTS maestro_tank_charts(
  tank_id uuid PRIMARY KEY, curve jsonb NOT NULL, initial_mm numeric NOT NULL
);
CREATE TABLE IF NOT EXISTS maestro_calibrations(tank uuid PRIMARY KEY,versions jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS maestro_manual_dips(
  station uuid NOT NULL, ref text NOT NULL, entry jsonb NOT NULL, recorded timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(station,ref)
);
ALTER TABLE shifts ADD COLUMN IF NOT EXISTS opening_meters jsonb;
ALTER TABLE shifts ADD COLUMN IF NOT EXISTS opening_tanks jsonb;
CREATE TABLE IF NOT EXISTS maestro_handovers(
  shift_id uuid PRIMARY KEY, next_id uuid UNIQUE NOT NULL, snapshot jsonb NOT NULL, reconciliation jsonb
);
ALTER TABLE maestro_handovers ADD COLUMN IF NOT EXISTS deposit jsonb;
CREATE UNIQUE INDEX IF NOT EXISTS maestro_one_open_shift ON shifts(station_id) WHERE status='open';

-- BEGIN checkout register
CREATE TABLE IF NOT EXISTS maestro_fuel_deliveries(
 company uuid NOT NULL, station uuid NOT NULL, id uuid PRIMARY KEY,
 reference text NOT NULL, started timestamptz NOT NULL DEFAULT clock_timestamp(),
 closed timestamptz, delivery jsonb NOT NULL, UNIQUE(company,station,reference));
CREATE UNIQUE INDEX IF NOT EXISTS maestro_active_delivery ON maestro_fuel_deliveries(company,station) WHERE closed IS NULL;
CREATE TABLE IF NOT EXISTS maestro_pos_carts(
 station uuid NOT NULL,company uuid NOT NULL,shift uuid NOT NULL,operator_id text NOT NULL,terminal text NOT NULL,
 expires timestamptz NOT NULL,PRIMARY KEY(station,shift,operator_id,terminal));
CREATE TABLE IF NOT EXISTS maestro_pos(
 station uuid NOT NULL,company uuid NOT NULL,shift uuid NOT NULL,ref text NOT NULL,
 recorded timestamptz DEFAULT clock_timestamp(),entry jsonb NOT NULL,PRIMARY KEY(station,shift,ref));
CREATE TABLE IF NOT EXISTS maestro_pos_fuel(station uuid NOT NULL,ticket bigint NOT NULL,ref text NOT NULL,PRIMARY KEY(station,ticket));

CREATE TABLE IF NOT EXISTS maestro_pos_refs(
 station uuid NOT NULL,method text NOT NULL,reference text NOT NULL,PRIMARY KEY(station,method,reference));
CREATE TABLE IF NOT EXISTS maestro_pos_products(
 station uuid NOT NULL,company uuid NOT NULL,sku text NOT NULL,name text NOT NULL,
 price integer NOT NULL CHECK(price>0),stock integer NOT NULL CHECK(stock>=0),PRIMARY KEY(station,sku));

ALTER TABLE maestro_pos_products ADD COLUMN IF NOT EXISTS category text, ADD COLUMN IF NOT EXISTS barcode text;
CREATE UNIQUE INDEX IF NOT EXISTS maestro_pos_barcode ON maestro_pos_products(station,barcode) WHERE barcode IS NOT NULL AND barcode<>'';

CREATE TABLE IF NOT EXISTS maestro_pos_no_vat (
 station uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('fuel','shop')),
 product text NOT NULL, PRIMARY KEY(station,kind,product)
);

CREATE TABLE IF NOT EXISTS maestro_station_region(
 station uuid PRIMARY KEY,company uuid NOT NULL,country text NOT NULL,
 registered boolean NOT NULL,changed_by uuid NOT NULL,changed_at timestamptz NOT NULL DEFAULT now()
);
-- Earlier versions allowed only Zambia. The server now validates against countryProfiles.json.
ALTER TABLE maestro_station_region DROP CONSTRAINT IF EXISTS maestro_station_region_country_check;
ALTER TABLE maestro_station_region ADD COLUMN IF NOT EXISTS tax_fuel boolean;


CREATE TABLE IF NOT EXISTS maestro_stockroom(
 company uuid NOT NULL,station uuid NOT NULL,book jsonb NOT NULL,
 PRIMARY KEY(company,station));

CREATE TABLE IF NOT EXISTS maestro_customers (
 company uuid PRIMARY KEY, book jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS maestro_customer_attempts (
 company uuid NOT NULL, operator_id text NOT NULL, started timestamptz NOT NULL, attempts integer NOT NULL,
 PRIMARY KEY(company,operator_id));
CREATE TABLE IF NOT EXISTS maestro_customer_journal (
 company uuid NOT NULL, station uuid NOT NULL, reference text NOT NULL, change jsonb NOT NULL, posting jsonb,
 recorded timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(company,reference));
-- END checkout register
CREATE TABLE IF NOT EXISTS maestro_nozzle_rules(
 company uuid NOT NULL, station uuid NOT NULL, rules jsonb NOT NULL,
 changed_by uuid NOT NULL, changed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(company,station));
CREATE TABLE IF NOT EXISTS maestro_nozzle_incidents(
 company uuid NOT NULL, station uuid NOT NULL, at_ms bigint NOT NULL,
 incident jsonb NOT NULL);
CREATE INDEX IF NOT EXISTS maestro_nozzle_at ON maestro_nozzle_incidents(company,station,at_ms DESC);

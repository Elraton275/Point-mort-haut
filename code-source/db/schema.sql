-- Point mort haut : schéma relationnel (PostgreSQL 14+)
-- Règle : une valeur inconnue reste NULL. Toute valeur technique publiée renvoie à une source.
CREATE TABLE make (id SERIAL PRIMARY KEY, name TEXT NOT NULL UNIQUE);
CREATE TABLE model (id SERIAL PRIMARY KEY, make_id INT NOT NULL REFERENCES make, name TEXT NOT NULL, UNIQUE (make_id, name));
CREATE TABLE generation (id SERIAL PRIMARY KEY, model_id INT NOT NULL REFERENCES model, code TEXT NOT NULL, UNIQUE (model_id, code));
CREATE TABLE phase (id SERIAL PRIMARY KEY, generation_id INT NOT NULL REFERENCES generation, name TEXT NOT NULL, UNIQUE (generation_id, name));
CREATE TABLE engine (
  id TEXT PRIMARY KEY, code TEXT NOT NULL, family TEXT, layout CHAR(1) NOT NULL CHECK (layout IN ('I','V','F')), cylinders SMALLINT NOT NULL CHECK (cylinders BETWEEN 1 AND 16),
  bore_mm NUMERIC(5,2) NOT NULL, stroke_mm NUMERIC(5,2) NOT NULL, bank_angle SMALLINT NOT NULL DEFAULT 0, firing_order SMALLINT[] , valves_per_cyl SMALLINT NOT NULL, cams_per_bank SMALLINT NOT NULL,
  turbos SMALLINT NOT NULL DEFAULT 0, fuel TEXT NOT NULL, injection TEXT, timing_drive TEXT, displacement_cc INT NOT NULL, compression NUMERIC(4,2),
  power_ch INT NOT NULL, power_rpm INT4RANGE NOT NULL, torque_nm INT NOT NULL, torque_rpm INT4RANGE NOT NULL, oil_l NUMERIC(4,1));
CREATE TABLE variant (
  id TEXT PRIMARY KEY, phase_id INT NOT NULL REFERENCES phase, engine_id TEXT NOT NULL REFERENCES engine, name TEXT NOT NULL, year_from SMALLINT NOT NULL, year_to SMALLINT,
  body TEXT NOT NULL, doors SMALLINT NOT NULL, mount TEXT NOT NULL, drive TEXT NOT NULL, gearbox TEXT NOT NULL, gearbox_kind TEXT NOT NULL CHECK (gearbox_kind IN ('manual','auto','dct')), gears SMALLINT NOT NULL, ratios NUMERIC(4,2)[], final_drive NUMERIC(4,2),
  length_mm INT NOT NULL, width_mm INT NOT NULL, height_mm INT NOT NULL, wheelbase_mm INT NOT NULL, mass_kg INT NOT NULL, mass_note TEXT, accel_0_100 NUMERIC(4,1), top_speed INT, consumption NUMERIC(4,1), lsd BOOLEAN,
  shape JSONB NOT NULL, glb_url TEXT, glb_license TEXT, CHECK (glb_url IS NULL OR glb_license IS NOT NULL));
CREATE INDEX variant_filter ON variant (body, drive, gearbox_kind, year_from, year_to);
CREATE INDEX engine_filter ON engine (fuel, cylinders, power_ch, torque_nm);
CREATE TABLE trim (id SERIAL PRIMARY KEY, name TEXT NOT NULL UNIQUE);
CREATE TABLE variant_trim (variant_id TEXT REFERENCES variant ON DELETE CASCADE, trim_id INT REFERENCES trim, PRIMARY KEY (variant_id, trim_id));
CREATE TABLE source (id SERIAL PRIMARY KEY, title TEXT NOT NULL, url TEXT NOT NULL UNIQUE);
CREATE TABLE variant_source (variant_id TEXT REFERENCES variant ON DELETE CASCADE, source_id INT REFERENCES source, covers TEXT NOT NULL, PRIMARY KEY (variant_id, source_id));
CREATE TABLE component (id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, role TEXT NOT NULL, level_1 TEXT NOT NULL, level_2 TEXT NOT NULL, level_3 TEXT NOT NULL, location TEXT, lifespan TEXT, cost TEXT);
CREATE TABLE component_link (a TEXT REFERENCES component, b TEXT REFERENCES component, PRIMARY KEY (a, b), CHECK (a <> b));
-- NULL dans position/reference : pièce présente par architecture, référence constructeur non renseignée
CREATE TABLE variant_component (variant_id TEXT REFERENCES variant ON DELETE CASCADE, component_id TEXT REFERENCES component, oem_reference TEXT, PRIMARY KEY (variant_id, component_id));
CREATE TABLE tuning_part (id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, component_id TEXT REFERENCES component, price TEXT, legal TEXT NOT NULL, power_gain NUMERIC(4,3), torque_gain NUMERIC(4,3));
CREATE TABLE tuning_requires (part_id TEXT REFERENCES tuning_part, requires_id TEXT REFERENCES tuning_part, PRIMARY KEY (part_id, requires_id));
CREATE TABLE tuning_fit (part_id TEXT REFERENCES tuning_part, variant_id TEXT REFERENCES variant ON DELETE CASCADE, status TEXT NOT NULL CHECK (status IN ('ok','cond','non')), reason TEXT NOT NULL, basis TEXT NOT NULL DEFAULT 'architecture' CHECK (basis IN ('architecture','reference')), PRIMARY KEY (part_id, variant_id));
CREATE TABLE app_user (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), xp INT NOT NULL DEFAULT 0);
CREATE TABLE favorite (user_id UUID REFERENCES app_user ON DELETE CASCADE, variant_id TEXT REFERENCES variant, PRIMARY KEY (user_id, variant_id));
CREATE TABLE build (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES app_user ON DELETE CASCADE, variant_id TEXT NOT NULL REFERENCES variant, name TEXT NOT NULL, look JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE build_part (build_id UUID REFERENCES build ON DELETE CASCADE, part_id TEXT REFERENCES tuning_part, PRIMARY KEY (build_id, part_id));
CREATE TABLE progress (user_id UUID REFERENCES app_user ON DELETE CASCADE, kind TEXT NOT NULL CHECK (kind IN ('lesson','quiz','find','case')), item TEXT NOT NULL, score INT, done_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id, kind, item));

-- For an existing PostgreSQL installation with account management already enabled.
-- Run as the owner only after approval. Substitute the actual runtime role for bhoomi_api.
BEGIN;
SET LOCAL lock_timeout = '4s';

CREATE TABLE IF NOT EXISTS public.bhoomi_farms (
    owner_id varchar(32) NOT NULL REFERENCES public.bhoomi_users(id) ON DELETE CASCADE,
    id varchar(32) NOT NULL,
    name varchar(100) NOT NULL,
    location varchar(200) NOT NULL,
    area_hectares double precision NOT NULL CHECK (area_hectares > 0 AND area_hectares <= 1000000),
    irrigation varchar(12) NOT NULL DEFAULT 'uncertain'
        CHECK (irrigation IN ('available', 'unavailable', 'uncertain')),
    soil_type varchar(80) NOT NULL DEFAULT '',
    current_crop varchar(80) NOT NULL DEFAULT '',
    previous_crop varchar(80) NOT NULL DEFAULT '',
    nitrogen double precision CHECK (nitrogen BETWEEN 0 AND 1000),
    phosphorus double precision CHECK (phosphorus BETWEEN 0 AND 1000),
    potassium double precision CHECK (potassium BETWEEN 0 AND 1000),
    ph double precision CHECK (ph BETWEEN 0 AND 14),
    soil_test_date varchar(10),
    archived boolean NOT NULL DEFAULT false,
    PRIMARY KEY (owner_id, id)
);

CREATE TABLE IF NOT EXISTS public.bhoomi_recommendations (
    id varchar(32) PRIMARY KEY,
    owner_id varchar(32) NOT NULL REFERENCES public.bhoomi_users(id) ON DELETE CASCADE,
    farm_id varchar(32),
    farm_name varchar(100),
    created_at timestamptz NOT NULL,
    inputs json NOT NULL,
    result json NOT NULL,
    FOREIGN KEY (owner_id, farm_id) REFERENCES public.bhoomi_farms(owner_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS ix_recommendations_owner_date
    ON public.bhoomi_recommendations (owner_id, created_at, id);
CREATE INDEX IF NOT EXISTS ix_recommendations_farm_date
    ON public.bhoomi_recommendations (owner_id, farm_id, created_at, id);

GRANT UPDATE (name, city, phone) ON public.bhoomi_users TO bhoomi_api;
GRANT SELECT, INSERT, UPDATE (name, location, area_hectares, irrigation, soil_type,
    current_crop, previous_crop, nitrogen, phosphorus, potassium, ph, soil_test_date, archived)
    ON public.bhoomi_farms TO bhoomi_api;
GRANT SELECT, INSERT ON public.bhoomi_recommendations TO bhoomi_api;
COMMIT;

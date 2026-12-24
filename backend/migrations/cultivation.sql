-- Phase 2A. Apply only after farm_workspace.sql, as the database owner.

BEGIN;

SET LOCAL search_path TO public;

CREATE TABLE IF NOT EXISTS bhoomi_crop_cycles (
	owner_id VARCHAR(32) NOT NULL,
	id VARCHAR(32) NOT NULL,
	farm_id VARCHAR(32) NOT NULL,
	crop VARCHAR(80) NOT NULL,
	variety VARCHAR(80) NOT NULL,
	area_hectares FLOAT NOT NULL,
	irrigation VARCHAR(12) NOT NULL,
	sown VARCHAR(10) NOT NULL,
	days INTEGER NOT NULL,
	finished VARCHAR(10),
	PRIMARY KEY (owner_id, id),
	FOREIGN KEY(owner_id, farm_id) REFERENCES bhoomi_farms (owner_id, id) ON DELETE CASCADE,
	CHECK (days BETWEEN 7 AND 3650 AND area_hectares > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_open_crop ON bhoomi_crop_cycles (owner_id, farm_id, crop, sown) WHERE finished IS NULL;

CREATE TABLE IF NOT EXISTS bhoomi_farm_tasks (
	owner_id VARCHAR(32) NOT NULL,
	cycle_id VARCHAR(32) NOT NULL,
	id VARCHAR(32) NOT NULL,
	day VARCHAR(10) NOT NULL,
	kind VARCHAR(32) NOT NULL,
	title VARCHAR(160) NOT NULL,
	done VARCHAR(10),
	PRIMARY KEY (owner_id, cycle_id, id),
	FOREIGN KEY(owner_id, cycle_id) REFERENCES bhoomi_crop_cycles (owner_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS bhoomi_growth (
	owner_id VARCHAR(32) NOT NULL,
	cycle_id VARCHAR(32) NOT NULL,
	id VARCHAR(32) NOT NULL,
	day VARCHAR(10) NOT NULL,
	stage VARCHAR(32) NOT NULL,
	note VARCHAR(500) NOT NULL,
	PRIMARY KEY (owner_id, cycle_id, id),
	FOREIGN KEY(owner_id, cycle_id) REFERENCES bhoomi_crop_cycles (owner_id, id) ON DELETE CASCADE
);

GRANT SELECT, INSERT, UPDATE (finished) ON public.bhoomi_crop_cycles TO bhoomi_api;

GRANT SELECT, INSERT, UPDATE (done) ON public.bhoomi_farm_tasks TO bhoomi_api;

GRANT SELECT, INSERT ON public.bhoomi_growth TO bhoomi_api;

COMMIT;

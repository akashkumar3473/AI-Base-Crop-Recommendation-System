-- Run as the table owner before deploying to an existing restricted PostgreSQL database.
-- Substitute the deployed backend role for bhoomi_api if it has a different name.
BEGIN;
SET LOCAL lock_timeout = '4s';
ALTER TABLE public.bhoomi_users
  ADD COLUMN IF NOT EXISTS blocked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS account_version integer NOT NULL DEFAULT 0;
GRANT UPDATE (blocked, account_version), DELETE ON public.bhoomi_users TO bhoomi_api;
COMMIT;

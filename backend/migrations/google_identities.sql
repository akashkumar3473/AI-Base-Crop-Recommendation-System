-- Run as the database owner after approval. Replace bhoomi_api with the runtime role.
BEGIN;
SET LOCAL lock_timeout = '4s';

CREATE TABLE IF NOT EXISTS public.bhoomi_google_identities (
    subject varchar(255) PRIMARY KEY,
    user_id varchar(32) NOT NULL UNIQUE REFERENCES public.bhoomi_users(id) ON DELETE CASCADE
);

GRANT SELECT, INSERT ON public.bhoomi_google_identities TO bhoomi_api;
COMMIT;

-- Supabase advisor 0014: keep extensions out of the public schema.
-- pg_net can't be moved, so reinstall it in the extensions schema (its functions stay in schema "net").
drop extension if exists pg_net;
create extension pg_net with schema extensions;

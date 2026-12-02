-- Move internal helper functions out of the public API (Supabase security advisor 0028/0029).
-- Policies refer to functions by id, so they keep working after the move.

create schema if not exists private;
grant usage on schema private to anon, authenticated;

alter function public.is_academy_owner(uuid) set schema private;
alter function public.is_guardian_of(uuid) set schema private;
alter function public.can_see_academy(uuid) set schema private;
alter function public.can_see_profile(uuid) set schema private;
alter function public.set_profile_phone() set schema private;

revoke execute on all functions in schema private from public, anon, authenticated;
-- RLS policies run these as the signed-in (or anonymous) user, so those roles need EXECUTE.
-- They are not reachable as API endpoints because the private schema is not exposed.
grant execute on function private.is_academy_owner(uuid), private.is_guardian_of(uuid),
  private.can_see_academy(uuid), private.can_see_profile(uuid) to anon, authenticated;

-- App functions that call the helpers by name need to find them
alter function public.decide_student(uuid, boolean) set search_path = public, private;
alter function public.invite_guardian(uuid, text, text) set search_path = public, private;

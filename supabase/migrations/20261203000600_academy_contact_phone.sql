-- The academy's WhatsApp/contact number, so students and parents can message the academy.
-- Starts as the owner's sign-in number; the owner can change it.
alter table public.academies
  add column contact_phone text check (contact_phone is null or contact_phone ~ '^[0-9]{10,13}$');

update public.academies a set contact_phone = public.digits(p.phone)
from public.profiles p where p.id = a.owner_id and a.contact_phone is null and public.digits(p.phone) <> '';

create or replace function private.fill_contact_phone() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.contact_phone is null then
    new.contact_phone := nullif(digits((select phone from profiles where id = new.owner_id)), '');
  end if;
  return new;
end $$;
revoke execute on function private.fill_contact_phone() from public, anon, authenticated;

create trigger academies_contact_phone before insert on public.academies
for each row execute function private.fill_contact_phone();

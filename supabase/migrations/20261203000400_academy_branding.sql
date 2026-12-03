-- Academy branding: each academy can set its own colour and logo.
-- Everyone in the academy (owner, students, parents) sees them after signing in.

alter table public.academies
  add column brand_color text,
  add column logo_path text;

-- Colour is a 6-digit hex like #1F6FEB (null = StudioPass blue)
alter table public.academies
  add constraint academies_brand_color_hex check (brand_color is null or brand_color ~ '^#[0-9A-Fa-f]{6}$');

-- Logo is a file in the academy-logos bucket, inside the academy's own folder
alter table public.academies
  add constraint academies_logo_path_own_folder check (logo_path is null or (logo_path like id::text || '/%' and length(logo_path) <= 200));

-- Owners already update their academy through the "owner updates academy" policy.

-- Logos are public images (shown to students and parents), max 2 MB
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('academy-logos', 'academy-logos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Only the academy owner can add, list, replace or remove files in the academy's folder.
-- (A helper function, so `name` is always the file path and never academies.name.)
create or replace function private.owns_logo_folder(p_object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.academies a
    where a.id::text = (storage.foldername(p_object_name))[1]
      and a.owner_id = (select auth.uid())
  );
$$;

revoke execute on function private.owns_logo_folder(text) from public, anon;
grant execute on function private.owns_logo_folder(text) to authenticated;

create policy "academy owner uploads logo" on storage.objects for insert to authenticated
  with check (bucket_id = 'academy-logos' and private.owns_logo_folder(name));
create policy "academy owner lists logos" on storage.objects for select to authenticated
  using (bucket_id = 'academy-logos' and private.owns_logo_folder(name));
create policy "academy owner updates logo" on storage.objects for update to authenticated
  using (bucket_id = 'academy-logos' and private.owns_logo_folder(name));
create policy "academy owner deletes logo" on storage.objects for delete to authenticated
  using (bucket_id = 'academy-logos' and private.owns_logo_folder(name));

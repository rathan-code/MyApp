-- StudioPass Phase 1: profiles, academies, batches, students, guardians (parents)
-- Every table has row-level security: people only see academies they own or belong to.

create extension if not exists pgcrypto;

-- ---------- Types ----------
create type public.app_role as enum ('owner', 'student', 'parent');
create type public.join_status as enum ('pending', 'approved', 'rejected');

-- ---------- Tables ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 80),
  phone text,
  primary_role public.app_role not null default 'student',
  created_at timestamptz not null default now()
);

create table public.academies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  address text,
  code text not null unique,
  latitude double precision,
  longitude double precision,
  checkin_radius_m integer not null default 100 check (checkin_radius_m between 30 and 500),
  created_at timestamptz not null default now()
);

create table public.batches (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  days smallint[] not null check (cardinality(days) between 1 and 7 and days <@ array[0,1,2,3,4,5,6]::smallint[]), -- 0 = Sunday
  start_time time not null,
  end_time time not null check (end_time > start_time),
  monthly_fee integer not null default 0 check (monthly_fee >= 0), -- rupees
  created_at timestamptz not null default now()
);

-- A student in an academy. user_id is null for a young child who has no login (managed by a parent).
create table public.students (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  batch_id uuid references public.batches (id) on delete set null,
  user_id uuid references public.profiles (id) on delete set null,
  full_name text not null check (char_length(full_name) between 1 and 80),
  status public.join_status not null default 'pending',
  requested_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index students_one_login_per_academy on public.students (academy_id, user_id) where user_id is not null and status <> 'rejected';

-- A parent or guardian of a student. Invited by phone; user_id is filled when that person signs in.
create table public.guardians (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  full_name text,
  phone text not null, -- digits only, with country code, e.g. 919876543210
  created_at timestamptz not null default now(),
  unique (student_id, phone)
);

create index on public.academies (owner_id);
create index on public.batches (academy_id);
create index on public.students (academy_id, status);
create index on public.students (user_id);
create index on public.guardians (user_id);
create index on public.guardians (phone);

-- ---------- Helper functions (security definer so policies don't recurse) ----------
create or replace function public.digits(p text) returns text
language sql immutable set search_path = '' as $$ select regexp_replace(coalesce(p, ''), '\D', '', 'g') $$;

create or replace function public.is_academy_owner(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from academies where id = a and owner_id = auth.uid())
$$;

create or replace function public.is_guardian_of(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from guardians where student_id = s and user_id = auth.uid())
$$;

create or replace function public.can_see_academy(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from academies where id = a and owner_id = auth.uid())
      or exists (select 1 from students st where st.academy_id = a
                 and (st.user_id = auth.uid() or st.requested_by = auth.uid()
                      or exists (select 1 from guardians g where g.student_id = st.id and g.user_id = auth.uid())))
$$;

-- People connected to me through an academy I own (so I can see their names)
create or replace function public.can_see_profile(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p = auth.uid()
      or exists (select 1 from students st join academies a on a.id = st.academy_id
                 where a.owner_id = auth.uid() and (st.user_id = p or st.requested_by = p))
      or exists (select 1 from guardians g join students st on st.id = g.student_id
                 join academies a on a.id = st.academy_id
                 where a.owner_id = auth.uid() and g.user_id = p)
$$;

-- ---------- Row-level security ----------
alter table public.profiles enable row level security;
alter table public.academies enable row level security;
alter table public.batches enable row level security;
alter table public.students enable row level security;
alter table public.guardians enable row level security;

create policy "see own and connected profiles" on public.profiles for select using (public.can_see_profile(id));
create policy "create own profile" on public.profiles for insert with check (id = auth.uid());
create policy "update own profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy "see my academies" on public.academies for select using (public.can_see_academy(id));
create policy "owner updates academy" on public.academies for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "owner deletes academy" on public.academies for delete using (owner_id = auth.uid());
-- academies are created only through create_academy() so the code is generated safely

create policy "see batches of my academies" on public.batches for select using (public.can_see_academy(academy_id));
create policy "owner adds batches" on public.batches for insert with check (public.is_academy_owner(academy_id));
create policy "owner edits batches" on public.batches for update using (public.is_academy_owner(academy_id)) with check (public.is_academy_owner(academy_id));
create policy "owner deletes batches" on public.batches for delete using (public.is_academy_owner(academy_id));

create policy "see students" on public.students for select using (
  public.is_academy_owner(academy_id) or user_id = auth.uid() or requested_by = auth.uid() or public.is_guardian_of(id));
-- students are created and approved only through functions below

create policy "see guardians" on public.guardians for select using (
  user_id = auth.uid()
  or exists (select 1 from public.students st where st.id = student_id
             and (st.user_id = auth.uid() or st.requested_by = auth.uid() or public.is_academy_owner(st.academy_id))));
create policy "remove guardian" on public.guardians for delete using (
  exists (select 1 from public.students st where st.id = student_id
          and (st.user_id = auth.uid() or public.is_academy_owner(st.academy_id))));

-- ---------- Functions the app calls ----------

-- Create an academy with a unique 6-character code (no confusing 0/O/1/I)
create or replace function public.create_academy(p_name text, p_address text default null)
returns public.academies
language plpgsql security definer set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  new_code text;
  result academies;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from profiles where id = auth.uid()) then raise exception 'Finish your profile first'; end if;
  loop
    new_code := '';
    for i in 1..6 loop
      new_code := new_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from academies where code = new_code);
  end loop;
  insert into academies (owner_id, name, address, code)
  values (auth.uid(), trim(p_name), nullif(trim(p_address), ''), new_code)
  returning * into result;
  return result;
end $$;

-- Look up an academy by code (for the join screen). Returns name and batches only.
create or replace function public.find_academy(p_code text)
returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'id', a.id, 'name', a.name, 'address', a.address,
    'batches', coalesce((select json_agg(json_build_object(
        'id', b.id, 'name', b.name, 'days', b.days, 'start_time', b.start_time,
        'end_time', b.end_time, 'monthly_fee', b.monthly_fee) order by b.start_time)
      from batches b where b.academy_id = a.id), '[]'::json))
  from academies a where a.code = upper(trim(p_code))
$$;

-- A student asks to join (for themselves, or a parent for their child)
create or replace function public.request_join(
  p_code text, p_batch_id uuid, p_student_name text,
  p_for_child boolean default false,
  p_parent_name text default null, p_parent_phone text default null)
returns public.students
language plpgsql security definer set search_path = public as $$
declare
  a academies;
  me profiles;
  result students;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'Finish your profile first'; end if;
  select * into a from academies where code = upper(trim(p_code));
  if a.id is null then raise exception 'No academy with that code'; end if;
  if a.owner_id = auth.uid() then raise exception 'You own this academy'; end if;
  if p_batch_id is not null and not exists (select 1 from batches where id = p_batch_id and academy_id = a.id) then
    raise exception 'That batch is not in this academy';
  end if;
  if not p_for_child and exists (select 1 from students where academy_id = a.id and user_id = auth.uid() and status <> 'rejected') then
    raise exception 'You already asked to join this academy';
  end if;

  insert into students (academy_id, batch_id, user_id, full_name, requested_by)
  values (a.id, p_batch_id, case when p_for_child then null else auth.uid() end,
          trim(p_student_name), auth.uid())
  returning * into result;

  if p_for_child then
    -- the parent asking is linked as guardian right away
    insert into guardians (student_id, user_id, full_name, phone)
    values (result.id, auth.uid(), me.full_name, coalesce(nullif(digits(me.phone), ''), 'user-' || auth.uid()));
  elsif nullif(digits(p_parent_phone), '') is not null then
    insert into guardians (student_id, full_name, phone)
    values (result.id, nullif(trim(p_parent_name), ''), digits(p_parent_phone))
    on conflict do nothing;
  end if;

  perform link_guardian_invites();
  return result;
end $$;

-- Owner approves or rejects a join request
create or replace function public.decide_student(p_student_id uuid, p_approve boolean)
returns public.students
language plpgsql security definer set search_path = public as $$
declare result students;
begin
  update students s set status = case when p_approve then 'approved'::join_status else 'rejected'::join_status end,
         decided_at = now()
  where s.id = p_student_id and s.status = 'pending' and is_academy_owner(s.academy_id)
  returning * into result;
  if result.id is null then raise exception 'Request not found or already decided'; end if;
  return result;
end $$;

-- Owner or the student adds a parent by phone number
create or replace function public.invite_guardian(p_student_id uuid, p_name text, p_phone text)
returns public.guardians
language plpgsql security definer set search_path = public as $$
declare
  s students;
  result guardians;
begin
  select * into s from students where id = p_student_id;
  if s.id is null or not (is_academy_owner(s.academy_id) or s.user_id = auth.uid() or s.requested_by = auth.uid()) then
    raise exception 'Not allowed';
  end if;
  if char_length(digits(p_phone)) < 10 then raise exception 'Enter a valid phone number'; end if;
  insert into guardians (student_id, full_name, phone)
  values (s.id, nullif(trim(p_name), ''), digits(p_phone))
  on conflict (student_id, phone) do update set full_name = coalesce(excluded.full_name, guardians.full_name)
  returning * into result;
  -- link right away if this parent already has an account
  update guardians g set user_id = p.id from profiles p
  where g.id = result.id and g.user_id is null and digits(p.phone) = g.phone;
  select * into result from guardians where id = result.id;
  return result;
end $$;

-- Called after sign-in: links any parent invites sent to my phone number
create or replace function public.link_guardian_invites()
returns integer
language plpgsql security definer set search_path = public as $$
declare
  my_phone text;
  n integer;
begin
  select digits(phone) into my_phone from auth.users where id = auth.uid();
  if coalesce(my_phone, '') = '' then return 0; end if;
  update guardians set user_id = auth.uid() where user_id is null and phone = my_phone;
  get diagnostics n = row_count;
  return n;
end $$;

-- Keep profiles.phone in sync with the signed-in phone number
create or replace function public.set_profile_phone() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.phone := (select phone from auth.users where id = new.id);
  return new;
end $$;
create trigger profiles_phone before insert or update on public.profiles
for each row execute function public.set_profile_phone();

-- Live updates: owners see new join requests without refreshing
alter publication supabase_realtime add table public.students;

-- Only signed-in users may call the app functions
revoke execute on function public.create_academy, public.find_academy, public.request_join,
  public.decide_student, public.invite_guardian, public.link_guardian_invites from public, anon;
grant execute on function public.create_academy, public.find_academy, public.request_join,
  public.decide_student, public.invite_guardian, public.link_guardian_invites to authenticated;

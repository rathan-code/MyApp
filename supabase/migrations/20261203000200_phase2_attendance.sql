-- StudioPass Phase 2: studio location, location check-in, attendance, leave, cancelled classes,
-- in-app notifications with Expo push, and an automatic absent job (every 5 minutes).
-- All class times are India time (Asia/Kolkata).

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ---------- Check-in settings per academy ----------
alter table public.academies
  add column checkin_open_before_min integer not null default 15 check (checkin_open_before_min between 0 and 120),
  add column late_after_min integer not null default 10 check (late_after_min between 0 and 120),
  add column checkin_close_after_min integer not null default 30 check (checkin_close_after_min between 5 and 180),
  add constraint late_before_close check (late_after_min <= checkin_close_after_min);

-- ---------- Tables ----------
create type public.attendance_status as enum ('present', 'late', 'absent', 'leave');

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  batch_id uuid not null references public.batches (id) on delete cascade,
  academy_id uuid not null references public.academies (id) on delete cascade,
  class_date date not null,
  status public.attendance_status not null,
  checked_in_at timestamptz,
  latitude double precision,
  longitude double precision,
  accuracy_m real,
  distance_m real,
  source text not null check (source in ('app', 'owner', 'auto')),
  marked_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, batch_id, class_date)
);
create index on public.attendance (academy_id, class_date);
create index on public.attendance (student_id, class_date desc);

create table public.leaves (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  academy_id uuid not null references public.academies (id) on delete cascade,
  leave_date date not null,
  reason text check (char_length(reason) <= 200),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (student_id, leave_date)
);
create index on public.leaves (academy_id, leave_date);

-- One row per batch per day once something happens to that class (cancelled, or absentees processed)
create table public.class_sessions (
  batch_id uuid not null references public.batches (id) on delete cascade,
  class_date date not null,
  cancelled boolean not null default false,
  cancel_reason text check (char_length(cancel_reason) <= 200),
  closed_at timestamptz,
  primary key (batch_id, class_date)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text not null,
  data jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);

create table public.push_tokens (
  token text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text,
  updated_at timestamptz not null default now()
);
create index on public.push_tokens (user_id);

-- ---------- Private helpers ----------
create or replace function private.ist_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create or replace function private.class_start(d date, t time) returns timestamptz
language sql immutable set search_path = '' as $$ select (d + t) at time zone 'Asia/Kolkata' $$;

-- metres between two points (haversine)
create or replace function private.distance_m(lat1 double precision, lng1 double precision,
                                              lat2 double precision, lng2 double precision)
returns double precision language sql immutable set search_path = '' as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)))
$$;

-- owner, the student, whoever asked for them to join, or a linked parent
create or replace function private.can_see_student(s uuid) returns boolean
language sql stable security definer set search_path = public, private as $$
  select exists (
    select 1 from students st join academies a on a.id = st.academy_id
    where st.id = s and (a.owner_id = auth.uid() or st.user_id = auth.uid() or st.requested_by = auth.uid()
                         or exists (select 1 from guardians g where g.student_id = st.id and g.user_id = auth.uid())))
$$;

create or replace function private.can_see_batch(b uuid) returns boolean
language sql stable security definer set search_path = public, private as $$
  select exists (select 1 from batches where id = b and can_see_academy(academy_id))
$$;

create or replace function private.notify(p_user uuid, p_title text, p_body text, p_data jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, title, body, data) values (p_user, p_title, p_body, coalesce(p_data, '{}'))
$$;

-- Notify a student (if they have a login) and all their linked parents
create or replace function private.notify_student_family(p_student uuid, p_title text, p_body text, p_data jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, title, body, data)
  select distinct uid, p_title, p_body, coalesce(p_data, '{}') || jsonb_build_object('student_id', p_student)
  from (
    select user_id as uid from students where id = p_student and user_id is not null
    union
    select user_id from guardians where student_id = p_student and user_id is not null
  ) r
$$;

-- Send each new notification as an Expo push to the user's phones
create or replace function private.send_push() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare
  messages jsonb;
begin
  select jsonb_agg(jsonb_build_object('to', token, 'title', new.title, 'body', new.body,
                                      'data', new.data, 'sound', 'default', 'channelId', 'default'))
  into messages from push_tokens where user_id = new.user_id;
  if messages is not null then
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      body := messages,
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb);
  end if;
  return new;
end $$;
create trigger notifications_push after insert on public.notifications
for each row execute function private.send_push();

-- ---------- Row-level security ----------
alter table public.attendance enable row level security;
alter table public.leaves enable row level security;
alter table public.class_sessions enable row level security;
alter table public.notifications enable row level security;
alter table public.push_tokens enable row level security;

create policy "see attendance" on public.attendance for select using (private.can_see_student(student_id));
create policy "see leaves" on public.leaves for select using (private.can_see_student(student_id));
create policy "see class sessions" on public.class_sessions for select using (private.can_see_batch(batch_id));
create policy "see my notifications" on public.notifications for select using (user_id = auth.uid());
create policy "mark my notifications read" on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy "see my push tokens" on public.push_tokens for select using (user_id = auth.uid());
-- everything else is written only through the functions below

-- ---------- Functions the app calls ----------

create or replace function public.set_academy_location(p_academy_id uuid, p_lat double precision,
                                                       p_lng double precision, p_radius_m integer default 100)
returns public.academies
language plpgsql security definer set search_path = public, private as $$
declare result academies;
begin
  if p_lat not between -90 and 90 or p_lng not between -180 and 180 then raise exception 'Invalid location'; end if;
  update academies set latitude = p_lat, longitude = p_lng, checkin_radius_m = coalesce(p_radius_m, checkin_radius_m)
  where id = p_academy_id and owner_id = auth.uid()
  returning * into result;
  if result.id is null then raise exception 'Only the academy owner can set the location'; end if;
  return result;
end $$;

-- Student (or their parent) checks in from the app at the studio
create or replace function public.check_in(p_student_id uuid, p_lat double precision, p_lng double precision,
                                           p_accuracy_m real default null, p_is_mock boolean default false)
returns json
language plpgsql security definer set search_path = public, private as $$
declare
  st students;
  a academies;
  b batches;
  today date := ist_today();
  starts timestamptz;
  dist double precision;
  allowed double precision;
  new_status attendance_status;
  existing attendance;
begin
  select * into st from students where id = p_student_id;
  if st.id is null or st.status <> 'approved' then raise exception 'You are not an active student here yet'; end if;
  if not (st.user_id = auth.uid() or exists (select 1 from guardians g where g.student_id = st.id and g.user_id = auth.uid())) then
    raise exception 'Not allowed';
  end if;
  select * into a from academies where id = st.academy_id;
  select * into b from batches where id = st.batch_id;
  if b.id is null then raise exception 'You are not in a batch yet. Ask the academy to add you to one.'; end if;
  if a.latitude is null then raise exception 'The studio has not set its location yet. Ask the owner to set it.'; end if;
  if not (extract(dow from today)::smallint = any (b.days)) then raise exception 'There is no % class today.', b.name; end if;
  if exists (select 1 from class_sessions where batch_id = b.id and class_date = today and cancelled) then
    raise exception 'Today''s class is cancelled.';
  end if;

  starts := class_start(today, b.start_time);
  if now() < starts - make_interval(mins => a.checkin_open_before_min) then
    raise exception 'Check-in opens at %.', to_char((starts - make_interval(mins => a.checkin_open_before_min)) at time zone 'Asia/Kolkata', 'FMHH12:MI am');
  end if;
  if now() > starts + make_interval(mins => a.checkin_close_after_min) then
    raise exception 'Check-in for today''s class has closed. Ask the academy to mark you.';
  end if;

  select * into existing from attendance where student_id = st.id and batch_id = b.id and class_date = today;
  if existing.id is not null and existing.status in ('present', 'late') then
    return json_build_object('status', existing.status, 'already', true, 'distance_m', existing.distance_m);
  end if;

  if coalesce(p_is_mock, false) then
    raise exception 'A fake-location app is on. Turn it off to check in.';
  end if;
  dist := distance_m(p_lat, p_lng, a.latitude, a.longitude);
  allowed := a.checkin_radius_m + least(coalesce(p_accuracy_m, 0), 50);
  if dist > allowed then
    raise exception 'You are % m from the studio. Check in when you reach.', round(dist)::int;
  end if;

  new_status := case when now() <= starts + make_interval(mins => a.late_after_min) then 'present' else 'late' end;
  insert into attendance (student_id, batch_id, academy_id, class_date, status, checked_in_at,
                          latitude, longitude, accuracy_m, distance_m, source, marked_by)
  values (st.id, b.id, a.id, today, new_status, now(), p_lat, p_lng, p_accuracy_m, dist, 'app', auth.uid())
  on conflict (student_id, batch_id, class_date) do update
    set status = excluded.status, checked_in_at = excluded.checked_in_at, latitude = excluded.latitude,
        longitude = excluded.longitude, accuracy_m = excluded.accuracy_m, distance_m = excluded.distance_m,
        source = 'app', marked_by = excluded.marked_by, updated_at = now();
  return json_build_object('status', new_status, 'already', false, 'distance_m', round(dist));
end $$;

-- Owner marks or corrects attendance by hand
create or replace function public.mark_attendance(p_student_id uuid, p_date date, p_status public.attendance_status)
returns public.attendance
language plpgsql security definer set search_path = public, private as $$
declare
  st students;
  result attendance;
begin
  select * into st from students where id = p_student_id;
  if st.id is null or not is_academy_owner(st.academy_id) then raise exception 'Only the academy owner can mark attendance'; end if;
  if st.batch_id is null then raise exception 'This student is not in a batch'; end if;
  if p_date > ist_today() then raise exception 'You can''t mark attendance for a future date'; end if;
  insert into attendance (student_id, batch_id, academy_id, class_date, status, source, marked_by)
  values (st.id, st.batch_id, st.academy_id, p_date, p_status, 'owner', auth.uid())
  on conflict (student_id, batch_id, class_date) do update
    set status = excluded.status, source = 'owner', marked_by = auth.uid(), updated_at = now()
  returning * into result;
  return result;
end $$;

-- Student or parent says the student won't come on a class day
create or replace function public.request_leave(p_student_id uuid, p_date date, p_reason text default null)
returns public.leaves
language plpgsql security definer set search_path = public, private as $$
declare
  st students;
  b batches;
  a academies;
  result leaves;
begin
  select * into st from students where id = p_student_id;
  if st.id is null or st.status <> 'approved' then raise exception 'Not an active student'; end if;
  if not (st.user_id = auth.uid() or st.requested_by = auth.uid()
          or exists (select 1 from guardians g where g.student_id = st.id and g.user_id = auth.uid())) then
    raise exception 'Not allowed';
  end if;
  if p_date < ist_today() then raise exception 'Pick today or a future date'; end if;
  select * into b from batches where id = st.batch_id;
  if b.id is null or not (extract(dow from p_date)::smallint = any (b.days)) then raise exception 'There is no class on that day'; end if;
  insert into leaves (student_id, academy_id, leave_date, reason, created_by)
  values (st.id, st.academy_id, p_date, nullif(trim(p_reason), ''), auth.uid())
  on conflict (student_id, leave_date) do update set reason = excluded.reason
  returning * into result;
  select * into a from academies where id = st.academy_id;
  perform notify(a.owner_id, 'Leave: ' || st.full_name,
                 st.full_name || ' won''t come to ' || b.name || ' on ' || to_char(p_date, 'Dy FMDD Mon') ||
                 coalesce(' (' || nullif(trim(p_reason), '') || ')', '') || '.',
                 jsonb_build_object('type', 'leave', 'academy_id', a.id, 'student_id', st.id));
  return result;
end $$;

create or replace function public.cancel_leave(p_leave_id uuid)
returns void
language plpgsql security definer set search_path = public, private as $$
begin
  delete from leaves l where l.id = p_leave_id and l.leave_date >= ist_today()
    and (l.created_by = auth.uid() or can_see_student(l.student_id) and exists (
      select 1 from students st where st.id = l.student_id and (st.user_id = auth.uid() or is_academy_owner(st.academy_id))));
  if not found then raise exception 'Leave not found or already past'; end if;
end $$;

-- Owner cancels (or restores) a class on a date; everyone in the batch is told
create or replace function public.set_class_cancelled(p_batch_id uuid, p_date date, p_cancelled boolean, p_reason text default null)
returns public.class_sessions
language plpgsql security definer set search_path = public, private as $$
declare
  b batches;
  result class_sessions;
  r record;
begin
  select * into b from batches where id = p_batch_id;
  if b.id is null or not is_academy_owner(b.academy_id) then raise exception 'Only the academy owner can do this'; end if;
  if p_date < ist_today() then raise exception 'Pick today or a future date'; end if;
  insert into class_sessions (batch_id, class_date, cancelled, cancel_reason)
  values (b.id, p_date, p_cancelled, nullif(trim(p_reason), ''))
  on conflict (batch_id, class_date) do update set cancelled = excluded.cancelled, cancel_reason = excluded.cancel_reason
  returning * into result;
  for r in select id from students where batch_id = b.id and status = 'approved' loop
    perform notify_student_family(r.id,
      case when p_cancelled then 'Class cancelled' else 'Class is on' end,
      b.name || ' on ' || to_char(p_date, 'Dy FMDD Mon') ||
        case when p_cancelled then ' is cancelled' || coalesce(': ' || nullif(trim(p_reason), ''), '') || '.'
             else ' will happen as usual.' end,
      jsonb_build_object('type', 'class', 'batch_id', b.id, 'date', p_date));
  end loop;
  return result;
end $$;

create or replace function public.register_push_token(p_token text, p_platform text default null)
returns void
language sql security definer set search_path = public as $$
  insert into push_tokens (token, user_id, platform, updated_at)
  values (p_token, auth.uid(), p_platform, now())
  on conflict (token) do update set user_id = auth.uid(), platform = excluded.platform, updated_at = now()
$$;

create or replace function public.unregister_push_token(p_token text)
returns void
language sql security definer set search_path = public as $$
  delete from push_tokens where token = p_token and user_id = auth.uid()
$$;

-- ---------- Notify on join requests and decisions (replaces the Phase 1 versions) ----------
create or replace function public.request_join(
  p_code text, p_batch_id uuid, p_student_name text,
  p_for_child boolean default false,
  p_parent_name text default null, p_parent_phone text default null)
returns public.students
language plpgsql security definer set search_path = public, private as $$
declare
  a academies;
  me profiles;
  result students;
  batch_name text;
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
    insert into guardians (student_id, user_id, full_name, phone)
    values (result.id, auth.uid(), me.full_name, coalesce(nullif(digits(me.phone), ''), 'user-' || auth.uid()));
  elsif nullif(digits(p_parent_phone), '') is not null then
    insert into guardians (student_id, full_name, phone)
    values (result.id, nullif(trim(p_parent_name), ''), digits(p_parent_phone))
    on conflict do nothing;
  end if;

  perform link_guardian_invites();

  select name into batch_name from batches where id = p_batch_id;
  perform notify(a.owner_id, 'New join request',
                 trim(p_student_name) || ' wants to join ' || coalesce(batch_name, a.name) ||
                 case when p_for_child then ' (added by parent ' || me.full_name || ')' else '' end || '.',
                 jsonb_build_object('type', 'join_request', 'academy_id', a.id, 'student_id', result.id));
  return result;
end $$;

create or replace function public.decide_student(p_student_id uuid, p_approve boolean)
returns public.students
language plpgsql security definer set search_path = public, private as $$
declare
  result students;
  academy_name text;
begin
  update students s set status = case when p_approve then 'approved'::join_status else 'rejected'::join_status end,
         decided_at = now()
  where s.id = p_student_id and s.status = 'pending' and is_academy_owner(s.academy_id)
  returning * into result;
  if result.id is null then raise exception 'Request not found or already decided'; end if;
  select name into academy_name from academies where id = result.academy_id;
  -- tell the student and whoever asked (a parent for a child)
  insert into notifications (user_id, title, body, data)
  select distinct uid,
    case when p_approve then 'Welcome to ' || academy_name else 'Join request not approved' end,
    case when p_approve then result.full_name || ' is now a student at ' || academy_name || '.'
         else academy_name || ' did not approve the request for ' || result.full_name || '.' end,
    jsonb_build_object('type', 'decision', 'student_id', result.id)
  from (select result.user_id as uid union select result.requested_by
        union select user_id from guardians where student_id = result.id) r
  where uid is not null;
  return result;
end $$;

-- ---------- Automatic absent marking (runs every 5 minutes) ----------
create or replace function private.process_absences()
returns integer
language plpgsql security definer set search_path = public, private as $$
declare
  today date := ist_today();
  b record;
  starts timestamptz;
  marked integer := 0;
  n integer;
begin
  for b in
    select bt.*, ac.checkin_close_after_min
    from batches bt join academies ac on ac.id = bt.academy_id
    where extract(dow from today)::smallint = any (bt.days)
      and now() >= class_start(today, bt.start_time) + make_interval(mins => ac.checkin_close_after_min)
      and not exists (select 1 from class_sessions cs where cs.batch_id = bt.id and cs.class_date = today
                      and (cs.cancelled or cs.closed_at is not null))
  loop
    starts := class_start(today, b.start_time);
    insert into class_sessions (batch_id, class_date, closed_at) values (b.id, today, now())
    on conflict (batch_id, class_date) do update set closed_at = now();

    -- approved leave
    insert into attendance (student_id, batch_id, academy_id, class_date, status, source)
    select st.id, b.id, b.academy_id, today, 'leave', 'auto'
    from students st join leaves l on l.student_id = st.id and l.leave_date = today
    where st.batch_id = b.id and st.status = 'approved'
    on conflict (student_id, batch_id, class_date) do nothing;

    -- everyone else who didn't check in (and was a student before class started)
    with ins as (
      insert into attendance (student_id, batch_id, academy_id, class_date, status, source)
      select st.id, b.id, b.academy_id, today, 'absent', 'auto'
      from students st
      where st.batch_id = b.id and st.status = 'approved' and st.decided_at < starts
      on conflict (student_id, batch_id, class_date) do nothing
      returning student_id
    ), recipients as (
      select st.user_id as uid, st.id as sid, st.full_name from ins join students st on st.id = ins.student_id
      where st.user_id is not null
      union
      select g.user_id, st.id, st.full_name from ins join students st on st.id = ins.student_id
      join guardians g on g.student_id = st.id where g.user_id is not null
    )
    insert into notifications (user_id, title, body, data)
    select uid, 'Missed class',
           full_name || ' missed ' || b.name || ' at ' || to_char(b.start_time, 'FMHH12:MI am') || ' today.',
           jsonb_build_object('type', 'absent', 'student_id', sid, 'batch_id', b.id, 'date', today)
    from recipients;

    get diagnostics n = row_count;
    marked := marked + n;
  end loop;
  return marked;
end $$;

select cron.schedule('studiopass-process-absences', '*/5 * * * *', 'select private.process_absences()');

-- ---------- Permissions ----------
revoke execute on function private.ist_today(), private.class_start(date, time),
  private.distance_m(double precision, double precision, double precision, double precision),
  private.notify(uuid, text, text, jsonb), private.notify_student_family(uuid, text, text, jsonb),
  private.send_push(), private.process_absences() from public, anon, authenticated;
revoke execute on function private.can_see_student(uuid), private.can_see_batch(uuid) from public;
grant execute on function private.can_see_student(uuid), private.can_see_batch(uuid) to anon, authenticated;

revoke execute on function public.set_academy_location, public.check_in, public.mark_attendance,
  public.request_leave, public.cancel_leave, public.set_class_cancelled,
  public.register_push_token, public.unregister_push_token,
  public.request_join, public.decide_student from public, anon;
grant execute on function public.set_academy_location, public.check_in, public.mark_attendance,
  public.request_leave, public.cancel_leave, public.set_class_cancelled,
  public.register_push_token, public.unregister_push_token,
  public.request_join, public.decide_student to authenticated;

-- Live updates for the owner's "today" list and the notification badge
alter publication supabase_realtime add table public.attendance, public.notifications;

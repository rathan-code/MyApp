-- StudioPass Phase 3 (new app design): fees and payments, QR check-in (replaces GPS check-in),
-- staff, trial leads with a public booking page, practice bits (audio), notices and teacher notes,
-- parent invite acceptance and alert preferences.
-- Money is in whole rupees. Dates and class times are India time.

-- =====================================================================
-- Academy, batch, student, guardian and profile extras
-- =====================================================================
create type public.academy_kind as enum ('dance', 'fitness', 'yoga', 'martial_arts', 'swimming', 'tuition', 'music', 'other');

alter table public.academies
  add column kind public.academy_kind not null default 'dance',
  add column upi_id text check (upi_id is null or upi_id ~ '^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{1,63}$'),
  add column payee_name text check (char_length(payee_name) <= 80),
  add column default_due_day smallint not null default 5 check (default_due_day between 1 and 28),
  add column qr_allow_checkout boolean not null default true,
  add column qr_only_in_window boolean not null default true,
  add column remind_before boolean not null default true,
  add column remind_on_due boolean not null default true,
  add column remind_after boolean not null default true,
  add column remind_weekly boolean not null default false,
  add column remind_parents boolean not null default true,
  add column gateway_status text not null default 'not_started'
    check (gateway_status in ('not_started', 'account_created', 'kyc_submitted', 'under_review', 'live')),
  add column receipt_seq integer not null default 0;

alter table public.batches add column trainer_name text check (char_length(trainer_name) <= 60);

alter table public.profiles
  add column language text not null default 'en' check (language in ('en', 'te', 'hi')),
  add column notify_fees boolean not null default true,
  add column notify_class boolean not null default true;

alter table public.guardians
  add column accepted_at timestamptz,
  add column alert_absent boolean not null default true,
  add column alert_checkout boolean not null default false;
-- Parents already linked before this change count as accepted
update public.guardians set accepted_at = now() where user_id is not null;

alter table public.attendance add column checked_out_at timestamptz;
alter table public.attendance drop constraint if exists attendance_source_check;
alter table public.attendance add constraint attendance_source_check check (source in ('app', 'owner', 'auto', 'qr', 'staff'));

-- =====================================================================
-- Staff and trainers (invited by phone, linked when they sign in)
-- =====================================================================
create table public.academy_staff (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  full_name text not null check (char_length(full_name) between 1 and 80),
  phone text not null, -- digits with country code
  created_at timestamptz not null default now(),
  unique (academy_id, phone)
);
create index on public.academy_staff (user_id);
alter table public.academy_staff enable row level security;

create or replace function private.is_academy_team(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from academies where id = a and owner_id = auth.uid())
      or exists (select 1 from academy_staff where academy_id = a and user_id = auth.uid())
$$;

-- Staff can see the academy like the owner does
create or replace function private.can_see_academy(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from academies where id = a and owner_id = auth.uid())
      or exists (select 1 from academy_staff where academy_id = a and user_id = auth.uid())
      or exists (select 1 from students st where st.academy_id = a
                 and (st.user_id = auth.uid() or st.requested_by = auth.uid()
                      or exists (select 1 from guardians g where g.student_id = st.id and g.user_id = auth.uid())))
$$;

create or replace function private.can_see_student(s uuid) returns boolean
language sql stable security definer set search_path = public, private as $$
  select exists (
    select 1 from students st join academies a on a.id = st.academy_id
    where st.id = s and (a.owner_id = auth.uid() or st.user_id = auth.uid() or st.requested_by = auth.uid()
                         or exists (select 1 from academy_staff x where x.academy_id = a.id and x.user_id = auth.uid())
                         or exists (select 1 from guardians g where g.student_id = st.id and g.user_id = auth.uid())))
$$;

create policy "see staff" on public.academy_staff for select using (private.can_see_academy(academy_id));
create policy "owner removes staff" on public.academy_staff for delete using (private.is_academy_owner(academy_id));

drop policy "see students" on public.students;
create policy "see students" on public.students for select using (
  private.is_academy_team(academy_id) or user_id = auth.uid() or requested_by = auth.uid() or private.is_guardian_of(id));

drop policy "see guardians" on public.guardians;
create policy "see guardians" on public.guardians for select using (
  user_id = auth.uid()
  or exists (select 1 from public.students st where st.id = student_id
             and (st.user_id = auth.uid() or st.requested_by = auth.uid() or private.is_academy_team(st.academy_id))));
-- Parents change their own alert settings
create policy "parent updates own link" on public.guardians for update using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.guardians from anon, authenticated;
grant update (alert_absent, alert_checkout) on public.guardians to authenticated;

-- Students: extra details the academy keeps
alter table public.students
  add column phone text, -- for students the academy added themselves (linked when they sign in)
  add column level text check (char_length(level) <= 60),
  add column date_of_birth date,
  add column plan_started_on date;
create index on public.students (phone);

-- =====================================================================
-- Fee plans, dues, payments, reminders
-- =====================================================================
create type public.fee_plan_kind as enum ('monthly', 'quarterly', 'class_pack', 'one_time');

create table public.fee_plans (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  kind public.fee_plan_kind not null,
  amount integer not null check (amount > 0 and amount <= 10000000),
  due_day smallint not null default 5 check (due_day between 1 and 28),
  late_fee integer not null default 0 check (late_fee >= 0),
  late_after_days smallint not null default 10 check (late_after_days between 0 and 90),
  classes smallint check (classes is null or classes between 1 and 500),       -- class packs
  valid_days smallint check (valid_days is null or valid_days between 1 and 730), -- class packs
  installments smallint not null default 1 check (installments between 1 and 12), -- one-time fees
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.fee_plans (academy_id);

alter table public.students add column fee_plan_id uuid references public.fee_plans (id) on delete set null;

create table public.dues (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  fee_plan_id uuid references public.fee_plans (id) on delete set null,
  key text not null, -- what this due is for, e.g. 'm:2026-12' (monthly) or 'p:<plan>:1' (installment)
  title text not null,
  amount integer not null check (amount > 0),
  due_date date not null,
  late_fee integer not null default 0,
  late_after_days smallint not null default 10,
  waived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (student_id, key)
);
create index on public.dues (academy_id, due_date);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  due_id uuid references public.dues (id) on delete set null,
  amount integer not null check (amount > 0),
  method text not null check (method in ('cash', 'upi', 'card', 'online', 'other')),
  paid_on date not null,
  note text check (char_length(note) <= 200),
  ref text check (char_length(ref) <= 60), -- UPI reference
  -- 'pending' = the student says they paid by UPI; the academy confirms
  status text not null default 'confirmed' check (status in ('confirmed', 'pending', 'rejected')),
  receipt_no text unique,
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.payments (academy_id, paid_on);
create index on public.payments (student_id);
create index on public.payments (due_id);

create table public.fee_reminders (
  id uuid primary key default gen_random_uuid(),
  due_id uuid not null references public.dues (id) on delete cascade,
  academy_id uuid not null references public.academies (id) on delete cascade,
  channel text not null check (channel in ('app', 'whatsapp', 'auto')),
  sent_by uuid references public.profiles (id) on delete set null,
  sent_at timestamptz not null default now()
);
create index on public.fee_reminders (due_id);

alter table public.fee_plans enable row level security;
alter table public.dues enable row level security;
alter table public.payments enable row level security;
alter table public.fee_reminders enable row level security;

create policy "see fee plans" on public.fee_plans for select using (private.can_see_academy(academy_id));
create policy "owner adds fee plans" on public.fee_plans for insert with check (private.is_academy_owner(academy_id));
create policy "owner edits fee plans" on public.fee_plans for update using (private.is_academy_owner(academy_id)) with check (private.is_academy_owner(academy_id));
create policy "owner deletes fee plans" on public.fee_plans for delete using (private.is_academy_owner(academy_id));
create policy "see dues" on public.dues for select using (private.can_see_student(student_id));
create policy "see payments" on public.payments for select using (private.can_see_student(student_id));
create policy "team sees reminders" on public.fee_reminders for select using (private.is_academy_team(academy_id));

-- Unpaid amount of a due (late fee included once it applies)
create or replace function private.due_balance(d public.dues) returns integer
language sql stable set search_path = public, private as $$
  select case when d.waived then 0 else greatest(0,
    d.amount + case when d.late_fee > 0 and ist_today() > d.due_date + d.late_after_days then d.late_fee else 0 end
    - coalesce((select sum(p.amount) from payments p where p.due_id = d.id and p.status = 'confirmed'), 0))::int end
$$;

-- Create monthly and quarterly dues that are due within the next 7 days (safe to run again)
create or replace function private.generate_dues(p_academy uuid default null)
returns integer
language plpgsql security definer set search_path = public, private as $$
declare
  today date := ist_today();
  m date;
  r record;
  due date;
  n integer := 0;
  k integer;
  start_month date;
begin
  for m in select generate_series(date_trunc('month', today)::date, (date_trunc('month', today) + interval '1 month')::date, interval '1 month')::date loop
    for r in
      select st.id, st.academy_id, st.decided_at, st.plan_started_on, a.default_due_day,
             p.id as plan_id, p.kind, p.amount as plan_amount, p.due_day, p.late_fee, p.late_after_days, p.name as plan_name,
             b.monthly_fee
      from students st
      join academies a on a.id = st.academy_id
      left join fee_plans p on p.id = st.fee_plan_id
      left join batches b on b.id = st.batch_id
      where st.status = 'approved'
        and (p_academy is null or st.academy_id = p_academy)
        and (st.decided_at is null or st.decided_at::date <= (m + interval '1 month' - interval '1 day')::date)
    loop
      if r.plan_id is null then
        -- no plan: the batch's monthly fee
        continue when coalesce(r.monthly_fee, 0) <= 0;
        due := m + (r.default_due_day - 1);
        continue when due > today + 7;
        insert into dues (academy_id, student_id, key, title, amount, due_date)
        values (r.academy_id, r.id, 'm:' || to_char(m, 'YYYY-MM'), to_char(m, 'FMMonth YYYY') || ' fee', r.monthly_fee, due)
        on conflict (student_id, key) do nothing;
      elsif r.kind = 'monthly' then
        due := m + (r.due_day - 1);
        continue when due > today + 7;
        insert into dues (academy_id, student_id, fee_plan_id, key, title, amount, due_date, late_fee, late_after_days)
        values (r.academy_id, r.id, r.plan_id, 'm:' || to_char(m, 'YYYY-MM'), to_char(m, 'FMMonth YYYY') || ' fee',
                r.plan_amount, due, r.late_fee, r.late_after_days)
        on conflict (student_id, key) do nothing;
      elsif r.kind = 'quarterly' then
        start_month := date_trunc('month', coalesce(r.plan_started_on, r.decided_at::date, today))::date;
        continue when m < start_month;
        continue when ((extract(year from m) - extract(year from start_month)) * 12 + extract(month from m) - extract(month from start_month))::int % 3 <> 0;
        due := m + (r.due_day - 1);
        continue when due > today + 7;
        insert into dues (academy_id, student_id, fee_plan_id, key, title, amount, due_date, late_fee, late_after_days)
        values (r.academy_id, r.id, r.plan_id, 'q:' || to_char(m, 'YYYY-MM'),
                'Quarterly fee (' || to_char(m, 'FMMon') || '–' || to_char(m + interval '2 months', 'FMMon YYYY') || ')',
                r.plan_amount, due, r.late_fee, r.late_after_days)
        on conflict (student_id, key) do nothing;
      else
        continue; -- class packs and one-time fees are created when the plan is given
      end if;
      get diagnostics k = row_count;
      n := n + k;
    end loop;
  end loop;
  return n;
end $$;

-- Owner or staff opens the fees screen: make sure this month's dues exist
create or replace function public.ensure_dues(p_academy_id uuid)
returns integer
language plpgsql security definer set search_path = public, private as $$
begin
  if not is_academy_team(p_academy_id) then raise exception 'Not allowed'; end if;
  return generate_dues(p_academy_id);
end $$;

-- Owner gives a student a fee plan
create or replace function public.assign_fee_plan(p_student_id uuid, p_plan_id uuid)
returns public.students
language plpgsql security definer set search_path = public, private as $$
declare
  st students;
  p fee_plans;
  today date := ist_today();
  each_amount integer;
  i integer;
begin
  select * into st from students where id = p_student_id;
  if st.id is null or not is_academy_owner(st.academy_id) then raise exception 'Only the academy owner can change fee plans'; end if;
  if p_plan_id is not null then
    select * into p from fee_plans where id = p_plan_id and academy_id = st.academy_id;
    if p.id is null then raise exception 'That fee plan is not in this academy'; end if;
  end if;
  update students set fee_plan_id = p_plan_id, plan_started_on = today where id = st.id returning * into st;

  if p.kind = 'class_pack' then
    insert into dues (academy_id, student_id, fee_plan_id, key, title, amount, due_date, late_fee, late_after_days)
    values (st.academy_id, st.id, p.id, 'p:' || p.id || ':' || to_char(today, 'YYYYMMDD'),
            p.name, p.amount, today, p.late_fee, p.late_after_days)
    on conflict (student_id, key) do nothing;
  elsif p.kind = 'one_time' then
    each_amount := ceil(p.amount::numeric / p.installments);
    for i in 1..p.installments loop
      insert into dues (academy_id, student_id, fee_plan_id, key, title, amount, due_date, late_fee, late_after_days)
      values (st.academy_id, st.id, p.id, 'p:' || p.id || ':' || i,
              p.name || case when p.installments > 1 then ' (part ' || i || ' of ' || p.installments || ')' else '' end,
              case when i = p.installments then p.amount - each_amount * (p.installments - 1) else each_amount end,
              (date_trunc('month', today) + make_interval(months => i - 1))::date + (p.due_day - 1),
              p.late_fee, p.late_after_days)
      on conflict (student_id, key) do nothing;
    end loop;
  end if;
  perform generate_dues(st.academy_id);
  return st;
end $$;

-- Owner removes a due (fee waived)
create or replace function public.waive_due(p_due_id uuid, p_waived boolean default true)
returns void
language plpgsql security definer set search_path = public, private as $$
begin
  update dues set waived = p_waived where id = p_due_id and is_academy_owner(academy_id);
  if not found then raise exception 'Only the academy owner can do this'; end if;
end $$;

-- Who should hear about a student's fees (the student and, if wanted, their parents)
create or replace function private.fee_recipients(p_student uuid, p_parents boolean default true)
returns table (uid uuid)
language sql stable security definer set search_path = public as $$
  select distinct r.uid from (
    select user_id as uid from students where id = p_student and user_id is not null
    union
    select user_id from guardians where student_id = p_student and user_id is not null and p_parents
  ) r join profiles pr on pr.id = r.uid where pr.notify_fees
$$;

create or replace function private.next_receipt_no(p_academy uuid) returns text
language sql security definer set search_path = public as $$
  update academies set receipt_seq = receipt_seq + 1 where id = p_academy
  returning code || '-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY') || '-' || lpad(receipt_seq::text, 4, '0')
$$;

-- Owner or staff records a payment (cash, or UPI/card paid to them directly)
create or replace function public.record_payment(
  p_student_id uuid, p_amount integer, p_method text, p_paid_on date default null,
  p_due_id uuid default null, p_note text default null, p_send_receipt boolean default true)
returns public.payments
language plpgsql security definer set search_path = public, private as $$
declare
  st students;
  d dues;
  a academies;
  result payments;
begin
  select * into st from students where id = p_student_id;
  if st.id is null or not is_academy_team(st.academy_id) then raise exception 'Only the academy can record payments'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'Enter the amount paid'; end if;
  if coalesce(p_paid_on, ist_today()) > ist_today() then raise exception 'The payment date can''t be in the future'; end if;
  if p_due_id is not null then
    select * into d from dues where id = p_due_id and student_id = st.id;
    if d.id is null then raise exception 'That fee is not for this student'; end if;
  else
    -- pay off the oldest unpaid fee
    select * into d from dues x where x.student_id = st.id and not x.waived and due_balance(x) > 0 order by x.due_date limit 1;
  end if;
  select * into a from academies where id = st.academy_id;
  insert into payments (academy_id, student_id, due_id, amount, method, paid_on, note, status, receipt_no, recorded_by)
  values (st.academy_id, st.id, d.id, p_amount, p_method, coalesce(p_paid_on, ist_today()), nullif(trim(p_note), ''),
          'confirmed', next_receipt_no(st.academy_id), auth.uid())
  returning * into result;
  if p_send_receipt then
    insert into notifications (user_id, title, body, data)
    select uid, 'Payment received',
           a.name || ' received ₹' || to_char(p_amount, 'FM99,99,99,999') || ' for ' || st.full_name ||
           coalesce(' (' || d.title || ')', '') || '. Receipt ' || result.receipt_no || '.',
           jsonb_build_object('type', 'payment', 'payment_id', result.id, 'student_id', st.id)
    from fee_recipients(st.id, true);
  end if;
  return result;
end $$;

-- Student or parent says they paid by UPI; the academy checks and confirms
create or replace function public.claim_upi_payment(p_due_ids uuid[], p_ref text default null)
returns setof public.payments
language plpgsql security definer set search_path = public, private as $$
declare
  did uuid;
  d dues;
  st students;
  result payments;
  bal integer;
begin
  if coalesce(array_length(p_due_ids, 1), 0) = 0 then raise exception 'Pick a fee to pay'; end if;
  foreach did in array p_due_ids loop
    select * into d from dues where id = did;
    if d.id is null then raise exception 'Fee not found'; end if;
    select * into st from students where id = d.student_id;
    if st.id is null or not (st.user_id = auth.uid() or st.requested_by = auth.uid()
        or exists (select 1 from guardians g where g.student_id = st.id and g.user_id = auth.uid())) then
      raise exception 'Not allowed';
    end if;
    bal := due_balance(d);
    continue when bal <= 0;
    continue when exists (select 1 from payments p where p.due_id = d.id and p.status = 'pending');
    insert into payments (academy_id, student_id, due_id, amount, method, paid_on, ref, status, recorded_by)
    values (d.academy_id, st.id, d.id, bal, 'upi', ist_today(), nullif(trim(p_ref), ''), 'pending', auth.uid())
    returning * into result;
    perform notify((select owner_id from academies where id = d.academy_id), 'Check a UPI payment',
      st.full_name || ' says ₹' || to_char(bal, 'FM99,99,99,999') || ' was paid by UPI for ' || d.title ||
      coalesce(' (ref ' || nullif(trim(p_ref), '') || ')', '') || '. Confirm once you see it in your bank.',
      jsonb_build_object('type', 'payment_check', 'academy_id', d.academy_id, 'payment_id', result.id));
    return next result;
  end loop;
end $$;

-- Owner or staff confirms (or rejects) a UPI payment the student reported
create or replace function public.decide_payment(p_payment_id uuid, p_confirm boolean)
returns public.payments
language plpgsql security definer set search_path = public, private as $$
declare
  p payments;
  st students;
  a academies;
begin
  select * into p from payments where id = p_payment_id and status = 'pending';
  if p.id is null or not is_academy_team(p.academy_id) then raise exception 'Payment not found or already checked'; end if;
  select * into st from students where id = p.student_id;
  select * into a from academies where id = p.academy_id;
  update payments set status = case when p_confirm then 'confirmed' else 'rejected' end,
         receipt_no = case when p_confirm then next_receipt_no(p.academy_id) end
  where id = p.id returning * into p;
  insert into notifications (user_id, title, body, data)
  select uid,
    case when p_confirm then 'Payment confirmed' else 'Payment not found' end,
    case when p_confirm then a.name || ' confirmed ₹' || to_char(p.amount, 'FM99,99,99,999') || ' for ' || st.full_name || '. Receipt ' || p.receipt_no || '.'
         else a.name || ' could not find the UPI payment of ₹' || to_char(p.amount, 'FM99,99,99,999') || ' for ' || st.full_name || '. Please contact them.' end,
    jsonb_build_object('type', 'payment', 'payment_id', p.id, 'student_id', st.id)
  from fee_recipients(st.id, true);
  return p;
end $$;

-- Owner or staff sends a fee reminder now (app alert to the student and parents)
create or replace function public.remind_dues(p_due_ids uuid[], p_channel text default 'app')
returns integer
language plpgsql security definer set search_path = public, private as $$
declare
  did uuid;
  d dues;
  st students;
  a academies;
  n integer := 0;
  bal integer;
begin
  foreach did in array coalesce(p_due_ids, '{}') loop
    select * into d from dues where id = did;
    continue when d.id is null or not is_academy_team(d.academy_id);
    bal := due_balance(d);
    continue when bal <= 0;
    select * into st from students where id = d.student_id;
    select * into a from academies where id = d.academy_id;
    insert into fee_reminders (due_id, academy_id, channel, sent_by) values (d.id, d.academy_id, p_channel, auth.uid());
    if p_channel = 'app' then
      insert into notifications (user_id, title, body, data)
      select uid, 'Fee reminder',
             'Hi ' || split_part(st.full_name, ' ', 1) || ', ' || d.title || ' of ₹' || to_char(bal, 'FM99,99,99,999') ||
             case when d.due_date < ist_today() then ' was due on ' else ' is due on ' end ||
             to_char(d.due_date, 'FMDD Mon') || '. Pay in the app. Paid in cash? Ignore this.',
             jsonb_build_object('type', 'fee', 'student_id', st.id, 'due_id', d.id)
      from fee_recipients(st.id, a.remind_parents);
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Daily: create dues, then send the automatic reminders each academy switched on
create or replace function private.process_fee_reminders()
returns integer
language plpgsql security definer set search_path = public, private as $$
declare
  today date := ist_today();
  r record;
  d dues;
  n integer := 0;
  bal integer;
begin
  perform generate_dues(null);
  for r in
    select d.*, a.remind_parents, st.full_name,
           today - d.due_date as days_late
    from dues d join academies a on a.id = d.academy_id join students st on st.id = d.student_id
    where not d.waived and st.status = 'approved'
      and ((a.remind_before and d.due_date = today + 3)
        or (a.remind_on_due and d.due_date = today)
        or (a.remind_after and d.due_date = today - 3)
        or (a.remind_weekly and (today - d.due_date) in (10, 17, 24)))
      and not exists (select 1 from fee_reminders f where f.due_id = d.id and f.channel = 'auto' and (f.sent_at at time zone 'Asia/Kolkata')::date = today)
  loop
    select * into d from dues where id = r.id;
    bal := due_balance(d);
    continue when bal <= 0;
    insert into fee_reminders (due_id, academy_id, channel) values (r.id, r.academy_id, 'auto');
    insert into notifications (user_id, title, body, data)
    select uid, case when r.days_late > 0 then 'Fee overdue' else 'Fee reminder' end,
           'Hi ' || split_part(r.full_name, ' ', 1) || ', ' || r.title || ' of ₹' || to_char(bal, 'FM99,99,99,999') ||
           case when r.days_late > 0 then ' was due on ' else ' is due on ' end || to_char(r.due_date, 'FMDD Mon') ||
           '. Pay in the app. Paid in cash? Ignore this.',
           jsonb_build_object('type', 'fee', 'student_id', r.student_id, 'due_id', r.id)
    from fee_recipients(r.student_id, r.remind_parents);
    n := n + 1;
  end loop;
  return n;
end $$;

-- 10:00 India time every day
select cron.schedule('studiopass-fee-reminders', '30 4 * * *', 'select private.process_fee_reminders()');

-- =====================================================================
-- QR check-in (replaces GPS check-in)
-- =====================================================================
create table public.academy_checkin_codes (
  academy_id uuid primary key references public.academies (id) on delete cascade,
  code text not null unique, -- 8 letters/numbers printed under the QR, also inside the QR
  updated_at timestamptz not null default now()
);
alter table public.academy_checkin_codes enable row level security;
-- Only the owner and staff can read the code (students get it only by scanning the poster)
create policy "team sees check-in code" on public.academy_checkin_codes for select using (private.is_academy_team(academy_id));

create or replace function private.new_checkin_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text := '';
begin
  for i in 1..8 loop c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1); end loop;
  return c;
end $$;

insert into public.academy_checkin_codes (academy_id, code)
select id, private.new_checkin_code() from public.academies on conflict do nothing;

create or replace function private.add_checkin_code() returns trigger
language plpgsql security definer set search_path = public, private as $$
begin
  insert into academy_checkin_codes (academy_id, code) values (new.id, new_checkin_code()) on conflict do nothing;
  return new;
end $$;
create trigger academies_checkin_code after insert on public.academies
for each row execute function private.add_checkin_code();

-- Owner makes a new code (old posters stop working)
create or replace function public.reset_checkin_code(p_academy_id uuid)
returns text
language plpgsql security definer set search_path = public, private as $$
declare c text := new_checkin_code();
begin
  if not is_academy_owner(p_academy_id) then raise exception 'Only the academy owner can do this'; end if;
  insert into academy_checkin_codes (academy_id, code, updated_at) values (p_academy_id, c, now())
  on conflict (academy_id) do update set code = excluded.code, updated_at = now();
  return c;
end $$;

-- Student (or parent) scans the poster at the door: check in, or check out on the second scan
create or replace function public.check_in_qr(p_student_id uuid, p_code text)
returns json
language plpgsql security definer set search_path = public, private as $$
declare
  st students;
  a academies;
  b batches;
  today date := ist_today();
  starts timestamptz;
  ends timestamptz;
  new_status attendance_status;
  existing attendance;
  clean text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  select * into st from students where id = p_student_id;
  if st.id is null or st.status <> 'approved' then raise exception 'You are not an active student here yet'; end if;
  if not (st.user_id = auth.uid() or exists (select 1 from guardians g where g.student_id = st.id and g.user_id = auth.uid())) then
    raise exception 'Not allowed';
  end if;
  select * into a from academies where id = st.academy_id;
  -- the QR holds "studiopass://checkin?a=<academy code>&k=<code>"; the code alone also works
  if not exists (select 1 from academy_checkin_codes c where c.academy_id = a.id
                 and (clean = c.code or clean like '%K' || c.code)) then
    raise exception 'This QR code is not for %. Scan the poster at your academy.', a.name;
  end if;
  select * into b from batches where id = st.batch_id;
  if b.id is null then raise exception 'You are not in a batch yet. Ask the academy to add you to one.'; end if;
  if not (extract(dow from today)::smallint = any (b.days)) then raise exception 'There is no % class today.', b.name; end if;
  if exists (select 1 from class_sessions where batch_id = b.id and class_date = today and cancelled) then
    raise exception 'Today''s class is cancelled.';
  end if;

  starts := class_start(today, b.start_time);
  ends := class_start(today, b.end_time);
  select * into existing from attendance where student_id = st.id and batch_id = b.id and class_date = today;

  if existing.id is not null and existing.status in ('present', 'late') then
    -- second scan = check out
    if a.qr_allow_checkout and existing.checked_out_at is null and now() >= coalesce(existing.checked_in_at, starts) + interval '5 minutes' then
      update attendance set checked_out_at = now(), updated_at = now() where id = existing.id;
      insert into notifications (user_id, title, body, data)
      select g.user_id, 'Checked out', st.full_name || ' left ' || b.name || ' at ' || to_char(now() at time zone 'Asia/Kolkata', 'FMHH12:MI am') || '.',
             jsonb_build_object('type', 'checkout', 'student_id', st.id)
      from guardians g where g.student_id = st.id and g.user_id is not null and g.alert_checkout and g.user_id <> auth.uid();
      return json_build_object('status', existing.status, 'action', 'checked_out', 'batch', b.name, 'at', now());
    end if;
    return json_build_object('status', existing.status, 'action', 'already', 'batch', b.name, 'at', existing.checked_in_at);
  end if;

  if a.qr_only_in_window then
    if now() < starts - make_interval(mins => a.checkin_open_before_min) then
      raise exception 'Check-in opens at %.', to_char((starts - make_interval(mins => a.checkin_open_before_min)) at time zone 'Asia/Kolkata', 'FMHH12:MI am');
    end if;
    if now() > starts + make_interval(mins => a.checkin_close_after_min) then
      raise exception 'Check-in for today''s class has closed. Ask the academy to mark you.';
    end if;
  elsif now() > ends then
    raise exception 'Today''s class is over. Ask the academy to mark you.';
  end if;

  new_status := case when now() <= starts + make_interval(mins => a.late_after_min) then 'present' else 'late' end;
  insert into attendance (student_id, batch_id, academy_id, class_date, status, checked_in_at, source, marked_by)
  values (st.id, b.id, a.id, today, new_status, now(), 'qr', auth.uid())
  on conflict (student_id, batch_id, class_date) do update
    set status = excluded.status, checked_in_at = excluded.checked_in_at, checked_out_at = null,
        source = 'qr', marked_by = excluded.marked_by, updated_at = now();
  return json_build_object('status', new_status, 'action', 'checked_in', 'batch', b.name, 'at', now());
end $$;

drop function if exists public.check_in(uuid, double precision, double precision, real, boolean);

-- Owner or staff marks or corrects attendance (staff allowed now)
create or replace function public.mark_attendance(p_student_id uuid, p_date date, p_status public.attendance_status)
returns public.attendance
language plpgsql security definer set search_path = public, private as $$
declare
  st students;
  result attendance;
  src text;
begin
  select * into st from students where id = p_student_id;
  if st.id is null or not is_academy_team(st.academy_id) then raise exception 'Only the academy can mark attendance'; end if;
  if st.batch_id is null then raise exception 'This student is not in a batch'; end if;
  if p_date > ist_today() then raise exception 'You can''t mark attendance for a future date'; end if;
  src := case when is_academy_owner(st.academy_id) then 'owner' else 'staff' end;
  insert into attendance (student_id, batch_id, academy_id, class_date, status, source, marked_by)
  values (st.id, st.batch_id, st.academy_id, p_date, p_status, src, auth.uid())
  on conflict (student_id, batch_id, class_date) do update
    set status = excluded.status, source = src, marked_by = auth.uid(), updated_at = now()
  returning * into result;
  return result;
end $$;

-- Missed-class alerts go only to parents who want them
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

    insert into attendance (student_id, batch_id, academy_id, class_date, status, source)
    select st.id, b.id, b.academy_id, today, 'leave', 'auto'
    from students st join leaves l on l.student_id = st.id and l.leave_date = today
    where st.batch_id = b.id and st.status = 'approved'
    on conflict (student_id, batch_id, class_date) do nothing;

    with ins as (
      insert into attendance (student_id, batch_id, academy_id, class_date, status, source)
      select st.id, b.id, b.academy_id, today, 'absent', 'auto'
      from students st
      where st.batch_id = b.id and st.status = 'approved' and st.decided_at < starts
      on conflict (student_id, batch_id, class_date) do nothing
      returning student_id
    ), recipients as (
      select st.user_id as uid, st.id as sid, st.full_name from ins join students st on st.id = ins.student_id
      join profiles p on p.id = st.user_id where p.notify_class
      union
      select g.user_id, st.id, st.full_name from ins join students st on st.id = ins.student_id
      join guardians g on g.student_id = st.id where g.user_id is not null and g.alert_absent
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

-- =====================================================================
-- Academies: kind on create; owner adds students and staff directly
-- =====================================================================
drop function if exists public.create_academy(text, text);
create or replace function public.create_academy(p_name text, p_address text default null, p_kind public.academy_kind default 'dance')
returns public.academies
language plpgsql security definer set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  new_code text;
  result academies;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from profiles where id = auth.uid()) then raise exception 'Finish your profile first'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Enter the academy name'; end if;
  loop
    new_code := '';
    for i in 1..6 loop
      new_code := new_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from academies where code = new_code);
  end loop;
  insert into academies (owner_id, name, address, code, kind)
  values (auth.uid(), trim(p_name), nullif(trim(p_address), ''), new_code, coalesce(p_kind, 'dance'))
  returning * into result;
  return result;
end $$;

-- Owner adds a student straight away (no join request), optionally with a parent
create or replace function public.add_student(
  p_academy_id uuid, p_batch_id uuid, p_name text, p_phone text default null,
  p_parent_name text default null, p_parent_phone text default null)
returns public.students
language plpgsql security definer set search_path = public, private as $$
declare
  result students;
  ph text := nullif(digits(p_phone), '');
  pph text := nullif(digits(p_parent_phone), '');
begin
  if not is_academy_owner(p_academy_id) then raise exception 'Only the academy owner can add students'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Enter the student''s name'; end if;
  if p_batch_id is not null and not exists (select 1 from batches where id = p_batch_id and academy_id = p_academy_id) then
    raise exception 'That batch is not in this academy';
  end if;
  if ph is not null and char_length(ph) < 10 then raise exception 'Check the student''s phone number'; end if;
  if pph is not null and char_length(pph) < 10 then raise exception 'Check the parent''s phone number'; end if;
  insert into students (academy_id, batch_id, user_id, full_name, status, requested_by, decided_at, phone)
  values (p_academy_id, p_batch_id,
          (select id from profiles where digits(phone) = ph and ph is not null limit 1),
          trim(p_name), 'approved', auth.uid(), now(), ph)
  returning * into result;
  if pph is not null then
    insert into guardians (student_id, full_name, phone) values (result.id, nullif(trim(p_parent_name), ''), pph)
    on conflict do nothing;
    update guardians g set user_id = p.id from profiles p
    where g.student_id = result.id and g.user_id is null and digits(p.phone) = g.phone;
  end if;
  perform generate_dues(p_academy_id);
  return result;
end $$;

-- Owner edits a student's batch and details
create or replace function public.update_student(
  p_student_id uuid, p_name text, p_batch_id uuid, p_level text default null, p_date_of_birth date default null)
returns public.students
language plpgsql security definer set search_path = public, private as $$
declare result students;
begin
  update students s set full_name = coalesce(nullif(trim(p_name), ''), s.full_name),
         batch_id = p_batch_id, level = nullif(trim(p_level), ''), date_of_birth = p_date_of_birth
  where s.id = p_student_id and is_academy_owner(s.academy_id)
    and (p_batch_id is null or exists (select 1 from batches b where b.id = p_batch_id and b.academy_id = s.academy_id))
  returning * into result;
  if result.id is null then raise exception 'Only the academy owner can change this'; end if;
  return result;
end $$;

create or replace function public.add_staff(p_academy_id uuid, p_name text, p_phone text)
returns public.academy_staff
language plpgsql security definer set search_path = public, private as $$
declare
  result academy_staff;
  ph text := digits(p_phone);
begin
  if not is_academy_owner(p_academy_id) then raise exception 'Only the academy owner can add staff'; end if;
  if char_length(ph) < 10 then raise exception 'Enter a valid phone number'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 1 then raise exception 'Enter their name'; end if;
  insert into academy_staff (academy_id, full_name, phone, user_id)
  values (p_academy_id, trim(p_name), ph, (select id from profiles where digits(phone) = ph limit 1))
  on conflict (academy_id, phone) do update set full_name = excluded.full_name
  returning * into result;
  if result.user_id is not null then
    perform notify(result.user_id, 'You were added as staff',
      'You can now mark attendance and record payments for ' || (select name from academies where id = p_academy_id) || '.',
      jsonb_build_object('type', 'staff', 'academy_id', p_academy_id));
  end if;
  return result;
end $$;

-- After sign-in: link parent invites, staff invites and students the academy added by phone
create or replace function public.link_guardian_invites()
returns integer
language plpgsql security definer set search_path = public as $$
declare
  my_phone text;
  n integer;
  m integer;
  k integer;
begin
  select digits(phone) into my_phone from auth.users where id = auth.uid();
  if coalesce(my_phone, '') = '' then return 0; end if;
  update guardians set user_id = auth.uid() where user_id is null and phone = my_phone;
  get diagnostics n = row_count;
  update academy_staff set user_id = auth.uid() where user_id is null and phone = my_phone;
  get diagnostics m = row_count;
  update students st set user_id = auth.uid() where st.user_id is null and st.phone = my_phone
    and not exists (select 1 from students x where x.academy_id = st.academy_id and x.user_id = auth.uid() and x.status <> 'rejected');
  get diagnostics k = row_count;
  return n + m + k;
end $$;

-- Parent confirms (or declines) being added for a child
create or replace function public.accept_guardian_invite(p_guardian_id uuid, p_accept boolean default true)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_accept then
    update guardians set accepted_at = now() where id = p_guardian_id and user_id = auth.uid();
  else
    delete from guardians where id = p_guardian_id and user_id = auth.uid() and accepted_at is null;
  end if;
  if not found then raise exception 'Invite not found'; end if;
end $$;

-- A parent who asks to join for their own child is accepted straight away
create or replace function private.guardian_self_accept() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.user_id is not null and new.user_id = auth.uid() then new.accepted_at := coalesce(new.accepted_at, now()); end if;
  return new;
end $$;
create trigger guardians_self_accept before insert on public.guardians
for each row execute function private.guardian_self_accept();

-- =====================================================================
-- Notices and teacher notes
-- =====================================================================
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  batch_id uuid references public.batches (id) on delete cascade, -- null = everyone
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 1000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.announcements (academy_id, created_at desc);
alter table public.announcements enable row level security;
create policy "see notices" on public.announcements for select using (private.can_see_academy(academy_id));
create policy "team deletes notices" on public.announcements for delete using (private.is_academy_team(academy_id));

create table public.student_notes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  academy_id uuid not null references public.academies (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  author_id uuid references public.profiles (id) on delete set null,
  author_name text,
  created_at timestamptz not null default now()
);
create index on public.student_notes (student_id, created_at desc);
alter table public.student_notes enable row level security;
create policy "see notes" on public.student_notes for select using (private.can_see_student(student_id));
create policy "team deletes notes" on public.student_notes for delete using (private.is_academy_team(academy_id));

create or replace function public.post_announcement(p_academy_id uuid, p_title text, p_body text default '', p_batch_id uuid default null)
returns public.announcements
language plpgsql security definer set search_path = public, private as $$
declare
  result announcements;
  r record;
  a academies;
begin
  if not is_academy_team(p_academy_id) then raise exception 'Only the academy can post notices'; end if;
  if char_length(trim(coalesce(p_title, ''))) = 0 then raise exception 'Add a title'; end if;
  select * into a from academies where id = p_academy_id;
  insert into announcements (academy_id, batch_id, title, body, created_by)
  values (p_academy_id, p_batch_id, trim(p_title), coalesce(trim(p_body), ''), auth.uid())
  returning * into result;
  for r in select id from students where academy_id = p_academy_id and status = 'approved'
           and (p_batch_id is null or batch_id = p_batch_id) loop
    perform notify_student_family(r.id, a.name || ': ' || result.title, coalesce(nullif(result.body, ''), result.title),
      jsonb_build_object('type', 'notice', 'academy_id', p_academy_id, 'announcement_id', result.id));
  end loop;
  return result;
end $$;

create or replace function public.add_student_note(p_student_id uuid, p_body text)
returns public.student_notes
language plpgsql security definer set search_path = public, private as $$
declare
  st students;
  result student_notes;
  me text;
begin
  select * into st from students where id = p_student_id;
  if st.id is null or not is_academy_team(st.academy_id) then raise exception 'Only the academy can add notes'; end if;
  if char_length(trim(coalesce(p_body, ''))) = 0 then raise exception 'Write the note first'; end if;
  select full_name into me from profiles where id = auth.uid();
  insert into student_notes (student_id, academy_id, body, author_id, author_name)
  values (st.id, st.academy_id, trim(p_body), auth.uid(), me)
  returning * into result;
  perform notify_student_family(st.id, 'Note from ' || coalesce(split_part(me, ' ', 1), 'your teacher'), result.body,
    jsonb_build_object('type', 'note', 'note_id', result.id));
  return result;
end $$;

-- =====================================================================
-- Trial leads and the public booking page
-- =====================================================================
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  phone text check (char_length(phone) <= 20),
  source text not null default 'link' check (source in ('link', 'instagram', 'walk_in', 'referral', 'other')),
  note text check (char_length(note) <= 300),
  preferred text check (char_length(preferred) <= 120), -- e.g. which batch / day
  status text not null default 'new' check (status in ('new', 'call_back', 'trial_booked', 'joined', 'lost')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.leads (academy_id, created_at desc);
alter table public.leads enable row level security;
create policy "team sees leads" on public.leads for select using (private.is_academy_team(academy_id));
create policy "team adds leads" on public.leads for insert with check (private.is_academy_team(academy_id));
create policy "team edits leads" on public.leads for update using (private.is_academy_team(academy_id)) with check (private.is_academy_team(academy_id));
create policy "team deletes leads" on public.leads for delete using (private.is_academy_team(academy_id));

-- For the public booking page: academy name and class times (no sign-in needed)
create or replace function public.academy_public_info(p_code text)
returns json
language sql stable security definer set search_path = public, private as $$
  select json_build_object(
    'name', a.name, 'address', a.address, 'kind', a.kind, 'logo_path', a.logo_path, 'brand_color', a.brand_color,
    'batches', coalesce((select json_agg(json_build_object('name', b.name, 'days', b.days, 'start_time', b.start_time,
        'end_time', b.end_time) order by b.start_time) from batches b where b.academy_id = a.id), '[]'::json))
  from academies a where a.code = upper(trim(p_code))
$$;

create or replace function public.book_trial(p_code text, p_name text, p_phone text, p_preferred text default null, p_note text default null)
returns boolean
language plpgsql security definer set search_path = public, private as $$
declare
  a academies;
  ph text := digits(p_phone);
begin
  select * into a from academies where code = upper(trim(p_code));
  if a.id is null then raise exception 'Academy not found'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Enter your name'; end if;
  if char_length(ph) < 10 or char_length(ph) > 13 then raise exception 'Enter a valid mobile number'; end if;
  -- simple spam guard
  if (select count(*) from leads where academy_id = a.id and phone = ph and created_at > now() - interval '1 day') >= 3 then
    raise exception 'You have already asked. The academy will call you.';
  end if;
  if (select count(*) from leads where academy_id = a.id and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Too many requests right now. Try again later.';
  end if;
  insert into leads (academy_id, name, phone, source, preferred, note)
  values (a.id, trim(p_name), ph, 'link', nullif(trim(p_preferred), ''), nullif(trim(p_note), ''));
  perform notify(a.owner_id, 'New trial request',
    trim(p_name) || ' wants a trial' || coalesce(' (' || nullif(trim(p_preferred), '') || ')', '') || '. Call ' || ph || '.',
    jsonb_build_object('type', 'lead', 'academy_id', a.id));
  return true;
end $$;

-- =====================================================================
-- Practice bits (song clips the teacher shares for home practice)
-- =====================================================================
create table public.songs (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  file_path text not null, -- in the practice-audio bucket: <academy id>/<file>
  duration_s real,
  bpm smallint not null default 100 check (bpm between 40 and 240),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (file_path like academy_id::text || '/%')
);
create table public.practice_bits (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs (id) on delete cascade,
  academy_id uuid not null references public.academies (id) on delete cascade,
  batch_id uuid references public.batches (id) on delete cascade, -- null = all batches
  name text not null check (char_length(name) between 1 and 60),
  start_s real not null check (start_s >= 0),
  end_s real not null,
  shared boolean not null default false,
  created_at timestamptz not null default now(),
  check (end_s > start_s)
);
create table public.practice_logs (
  id uuid primary key default gen_random_uuid(),
  bit_id uuid not null references public.practice_bits (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  played_at timestamptz not null default now()
);
create index on public.songs (academy_id);
create index on public.practice_bits (academy_id);
create index on public.practice_logs (bit_id);
alter table public.songs enable row level security;
alter table public.practice_bits enable row level security;
alter table public.practice_logs enable row level security;

create policy "see songs" on public.songs for select using (private.can_see_academy(academy_id));
create policy "team adds songs" on public.songs for insert with check (private.is_academy_team(academy_id));
create policy "team edits songs" on public.songs for update using (private.is_academy_team(academy_id)) with check (private.is_academy_team(academy_id));
create policy "team deletes songs" on public.songs for delete using (private.is_academy_team(academy_id));
create policy "see bits" on public.practice_bits for select using (
  private.is_academy_team(academy_id) or (shared and private.can_see_academy(academy_id)));
create policy "team adds bits" on public.practice_bits for insert with check (private.is_academy_team(academy_id));
create policy "team edits bits" on public.practice_bits for update using (private.is_academy_team(academy_id)) with check (private.is_academy_team(academy_id));
create policy "team deletes bits" on public.practice_bits for delete using (private.is_academy_team(academy_id));
create policy "see practice logs" on public.practice_logs for select using (private.can_see_student(student_id));

create or replace function public.log_practice(p_bit_id uuid, p_student_id uuid)
returns void
language plpgsql security definer set search_path = public, private as $$
begin
  if not exists (select 1 from students st join practice_bits pb on pb.academy_id = st.academy_id and pb.id = p_bit_id
                 where st.id = p_student_id and (st.user_id = auth.uid()
                   or exists (select 1 from guardians g where g.student_id = st.id and g.user_id = auth.uid()))) then
    raise exception 'Not allowed';
  end if;
  -- one log per student per bit per hour is enough
  if not exists (select 1 from practice_logs where bit_id = p_bit_id and student_id = p_student_id and played_at > now() - interval '1 hour') then
    insert into practice_logs (bit_id, student_id) values (p_bit_id, p_student_id);
  end if;
end $$;

create or replace function public.share_practice_bit(p_bit_id uuid, p_shared boolean)
returns public.practice_bits
language plpgsql security definer set search_path = public, private as $$
declare
  result practice_bits;
  r record;
  s songs;
begin
  update practice_bits set shared = p_shared where id = p_bit_id and is_academy_team(academy_id) returning * into result;
  if result.id is null then raise exception 'Not allowed'; end if;
  if p_shared then
    select * into s from songs where id = result.song_id;
    for r in select id from students where academy_id = result.academy_id and status = 'approved'
             and (result.batch_id is null or batch_id = result.batch_id) loop
      perform notify_student_family(r.id, 'New practice bit', '"' || result.name || '" from ' || s.title || ' is ready to practise.',
        jsonb_build_object('type', 'practice', 'bit_id', result.id));
    end loop;
  end if;
  return result;
end $$;

-- Song files: private bucket, folder = academy id. Team uploads; everyone in the academy can play.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('practice-audio', 'practice-audio', false, 26214400,
        array['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/aac', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/webm'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function private.audio_folder_team(p_object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when (storage.foldername(p_object_name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then private.is_academy_team(((storage.foldername(p_object_name))[1])::uuid) else false end
$$;
create or replace function private.audio_folder_member(p_object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when (storage.foldername(p_object_name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then private.can_see_academy(((storage.foldername(p_object_name))[1])::uuid) else false end
$$;
revoke execute on function private.audio_folder_team(text), private.audio_folder_member(text) from public, anon;
grant execute on function private.audio_folder_team(text), private.audio_folder_member(text) to authenticated;

create policy "team uploads audio" on storage.objects for insert to authenticated
  with check (bucket_id = 'practice-audio' and private.audio_folder_team(name));
create policy "academy plays audio" on storage.objects for select to authenticated
  using (bucket_id = 'practice-audio' and private.audio_folder_member(name));
create policy "team deletes audio" on storage.objects for delete to authenticated
  using (bucket_id = 'practice-audio' and private.audio_folder_team(name));

-- =====================================================================
-- Live updates and permissions
-- =====================================================================
alter publication supabase_realtime add table public.payments, public.dues;

revoke execute on function private.is_academy_team(uuid) from public;
grant execute on function private.is_academy_team(uuid) to anon, authenticated;
revoke execute on function private.due_balance(public.dues), private.generate_dues(uuid), private.fee_recipients(uuid, boolean),
  private.next_receipt_no(uuid), private.process_fee_reminders(), private.new_checkin_code(), private.add_checkin_code(),
  private.guardian_self_accept() from public, anon, authenticated;

revoke execute on function public.ensure_dues, public.assign_fee_plan, public.waive_due, public.record_payment,
  public.claim_upi_payment, public.decide_payment, public.remind_dues, public.reset_checkin_code, public.check_in_qr,
  public.create_academy, public.add_student, public.update_student, public.add_staff, public.accept_guardian_invite,
  public.post_announcement, public.add_student_note, public.log_practice, public.share_practice_bit,
  public.mark_attendance, public.link_guardian_invites from public, anon;
grant execute on function public.ensure_dues, public.assign_fee_plan, public.waive_due, public.record_payment,
  public.claim_upi_payment, public.decide_payment, public.remind_dues, public.reset_checkin_code, public.check_in_qr,
  public.create_academy, public.add_student, public.update_student, public.add_staff, public.accept_guardian_invite,
  public.post_announcement, public.add_student_note, public.log_practice, public.share_practice_bit,
  public.mark_attendance, public.link_guardian_invites to authenticated;
-- The booking page works without signing in
grant execute on function public.academy_public_info(text), public.book_trial(text, text, text, text, text) to anon, authenticated;

-- MehnatMoney AI: initial schema for Supabase (PostgreSQL 15 or newer).
-- Money is stored as integer paise. Dates are India calendar dates.

-- ---------- Tables ----------

create table public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  display_name    text check (char_length(display_name) <= 80),
  occupation      text check (char_length(occupation) <= 80),
  language        text not null default 'hi' check (language in ('hi', 'en')),
  consent_version text,
  consented_at    timestamptz,
  created_at      timestamptz not null default now()
);

create table public.employers (
  id                       uuid primary key default gen_random_uuid(),
  owner_id                 uuid not null default auth.uid()
                             references public.profiles (id) on delete cascade,
  name                     text not null check (char_length(btrim(name)) between 1 and 80),
  note                     text check (char_length(note) <= 200),
  default_daily_rate_paise bigint check (default_daily_rate_paise between 1 and 1000000000),
  -- Positive: employer already owes the worker. Negative: worker holds an advance.
  opening_balance_paise    bigint not null default 0
                             check (opening_balance_paise between -1000000000 and 1000000000),
  archived_at              timestamptz,
  created_at               timestamptz not null default now(),
  unique (id, owner_id)
);

-- One row per confirmed command. The idempotency key blocks double saves.
-- No audio and no transcript is stored.
create table public.voice_commands (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null default auth.uid()
                    references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  intent          text not null check (intent in (
                    'RECORD_WORK', 'RECORD_PAYMENT', 'RECORD_ADVANCE',
                    'RECORD_WORK_AND_PAYMENT', 'RECORD_DEDUCTION', 'RECORD_STATEMENT')),
  source          text not null check (source in ('voice', 'tap')),
  confirmed_at    timestamptz not null default now(),
  unique (owner_id, idempotency_key),
  unique (id, owner_id)
);

create table public.work_logs (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null default auth.uid()
                     references public.profiles (id) on delete cascade,
  employer_id      uuid not null,
  command_id       uuid,
  work_date        date not null,
  attendance       text not null check (attendance in ('full', 'half', 'absent')),
  -- Copied at the time of entry, so later rate changes do not alter history.
  -- May be empty only for an absent day.
  daily_rate_paise bigint check (daily_rate_paise between 1 and 1000000000),
  overtime_paise   bigint not null default 0 check (overtime_paise between 0 and 1000000000),
  -- A half day of an odd number of paise is rounded down.
  earned_paise     bigint generated always as (
                     case attendance
                       when 'full' then daily_rate_paise
                       when 'half' then daily_rate_paise / 2
                       else 0
                     end + overtime_paise
                   ) stored,
  voided_at        timestamptz,
  created_at       timestamptz not null default now(),
  check (attendance = 'absent' or daily_rate_paise is not null),
  foreign key (employer_id, owner_id) references public.employers (id, owner_id),
  foreign key (command_id, owner_id) references public.voice_commands (id, owner_id)
);

-- One active work entry per employer per day. Extra hours go in overtime_paise.
create unique index work_logs_one_per_day
  on public.work_logs (owner_id, employer_id, work_date) where voided_at is null;

create table public.payments (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null default auth.uid()
                 references public.profiles (id) on delete cascade,
  employer_id  uuid not null,
  command_id   uuid,
  payment_date date not null,
  kind         text not null default 'wage' check (kind in ('wage', 'advance')),
  amount_paise bigint not null check (amount_paise between 1 and 1000000000),
  voided_at    timestamptz,
  created_at   timestamptz not null default now(),
  foreign key (employer_id, owner_id) references public.employers (id, owner_id),
  foreign key (command_id, owner_id) references public.voice_commands (id, owner_id)
);

-- Only deductions that the worker agrees with.
create table public.deductions (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null default auth.uid()
                   references public.profiles (id) on delete cascade,
  employer_id    uuid not null,
  command_id     uuid,
  deduction_date date not null,
  amount_paise   bigint not null check (amount_paise between 1 and 1000000000),
  reason         text check (char_length(reason) <= 200),
  voided_at      timestamptz,
  created_at     timestamptz not null default now(),
  foreign key (employer_id, owner_id) references public.employers (id, owner_id),
  foreign key (command_id, owner_id) references public.voice_commands (id, owner_id)
);

-- What the employer SAYS the worker earned in a period. It never changes balances.
create table public.employer_statements (
  id                    uuid primary key default gen_random_uuid(),
  owner_id              uuid not null default auth.uid()
                          references public.profiles (id) on delete cascade,
  employer_id           uuid not null,
  command_id            uuid,
  period_start          date not null,
  period_end            date not null,
  stated_earnings_paise bigint not null check (stated_earnings_paise between 0 and 1000000000),
  voided_at             timestamptz,
  created_at            timestamptz not null default now(),
  check (period_end >= period_start),
  foreign key (employer_id, owner_id) references public.employers (id, owner_id),
  foreign key (command_id, owner_id) references public.voice_commands (id, owner_id)
);

create table public.audit_logs (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles (id) on delete cascade,
  table_name text not null,
  record_id  uuid not null,
  action     text not null check (action in ('INSERT', 'UPDATE')),
  old_data   jsonb,
  new_data   jsonb not null,
  created_at timestamptz not null default now()
);

create table public.ai_usage (
  owner_id   uuid not null references public.profiles (id) on delete cascade,
  usage_date date not null,
  requests   integer not null default 0,
  primary key (owner_id, usage_date)
);

create index payments_by_employer   on public.payments (owner_id, employer_id, payment_date);
create index deductions_by_employer on public.deductions (owner_id, employer_id, deduction_date);
create index statements_by_employer on public.employer_statements (owner_id, employer_id);
create index audit_by_owner         on public.audit_logs (owner_id, created_at);

-- ---------- Triggers ----------

create function public.write_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs (owner_id, table_name, record_id, action, old_data, new_data)
  values (new.owner_id, tg_table_name, new.id, tg_op,
          case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new));
  return new;
end $$;

-- A cancelled record stays cancelled. To correct it, add a new record.
create function public.protect_voided() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.voided_at is not null then
    raise exception 'record is already cancelled';
  end if;
  return new;
end $$;

create function public.reject_future_date() returns trigger
language plpgsql set search_path = '' as $$
declare
  d date := (to_jsonb(new) ->> tg_argv[0])::date;
begin
  if d > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'date cannot be in the future';
  end if;
  return new;
end $$;

create trigger work_logs_date   before insert on public.work_logs
  for each row execute function public.reject_future_date('work_date');
create trigger payments_date    before insert on public.payments
  for each row execute function public.reject_future_date('payment_date');
create trigger deductions_date  before insert on public.deductions
  for each row execute function public.reject_future_date('deduction_date');

create trigger work_logs_void  before update on public.work_logs
  for each row execute function public.protect_voided();
create trigger payments_void   before update on public.payments
  for each row execute function public.protect_voided();
create trigger deductions_void before update on public.deductions
  for each row execute function public.protect_voided();
create trigger statements_void before update on public.employer_statements
  for each row execute function public.protect_voided();

create trigger employers_audit  after insert or update on public.employers
  for each row execute function public.write_audit();
create trigger work_logs_audit  after insert or update on public.work_logs
  for each row execute function public.write_audit();
create trigger payments_audit   after insert or update on public.payments
  for each row execute function public.write_audit();
create trigger deductions_audit after insert or update on public.deductions
  for each row execute function public.write_audit();
create trigger statements_audit after insert or update on public.employer_statements
  for each row execute function public.write_audit();

-- ---------- Balances ----------

-- balance = opening + earned - deductions - all payments (wage and advance)
create view public.employer_balances with (security_invoker = true) as
select
  e.id as employer_id,
  e.owner_id,
  e.name,
  e.opening_balance_paise,
  t.earned_paise,
  t.deducted_paise,
  t.paid_paise,
  greatest(b.balance, 0)  as pending_paise,
  greatest(-b.balance, 0) as advance_held_paise
from public.employers e
cross join lateral (
  select
    coalesce((select sum(w.earned_paise) from public.work_logs w
              where w.employer_id = e.id and w.voided_at is null), 0)::bigint as earned_paise,
    coalesce((select sum(d.amount_paise) from public.deductions d
              where d.employer_id = e.id and d.voided_at is null), 0)::bigint as deducted_paise,
    coalesce((select sum(p.amount_paise) from public.payments p
              where p.employer_id = e.id and p.voided_at is null), 0)::bigint as paid_paise
) t
cross join lateral (
  select e.opening_balance_paise + t.earned_paise - t.deducted_paise - t.paid_paise as balance
) b;

-- Which work days are still unpaid. Payments and deductions clear the OLDEST dues first
-- (the opening balance is the oldest). Calculated on read, so corrections apply at once.
create view public.work_log_dues with (security_invoker = true) as
with ordered as (
  select w.id, w.owner_id, w.employer_id, w.work_date, w.earned_paise,
         coalesce(sum(w.earned_paise) over (
           partition by w.employer_id order by w.work_date, w.created_at, w.id
           rows between unbounded preceding and 1 preceding), 0) as earlier_paise
  from public.work_logs w
  where w.voided_at is null
)
select
  o.id as work_log_id,
  o.owner_id,
  o.employer_id,
  o.work_date,
  o.earned_paise,
  (o.earned_paise
     - least(o.earned_paise,
             greatest(b.paid_paise + b.deducted_paise - b.opening_balance_paise
                      - o.earlier_paise, 0)))::bigint as due_paise
from ordered o
join public.employer_balances b on b.employer_id = o.employer_id;

-- Compares the worker's records with what the employer says was earned.
-- This is separate from pending wages.
create function public.check_discrepancy(p_statement_id uuid)
returns table (
  expected_paise   bigint,
  stated_paise     bigint,
  shortfall_paise  bigint,
  excess_paise     bigint,
  days_recorded    bigint
)
language sql stable security invoker set search_path = '' as $$
  select x.expected,
         s.stated_earnings_paise,
         greatest(x.expected - s.stated_earnings_paise, 0),
         greatest(s.stated_earnings_paise - x.expected, 0),
         x.days
  from public.employer_statements s
  cross join lateral (
    select
      (coalesce((select sum(w.earned_paise) from public.work_logs w
                 where w.employer_id = s.employer_id and w.voided_at is null
                   and w.work_date between s.period_start and s.period_end), 0)
       - coalesce((select sum(d.amount_paise) from public.deductions d
                   where d.employer_id = s.employer_id and d.voided_at is null
                     and d.deduction_date between s.period_start and s.period_end), 0)
      )::bigint as expected,
      (select count(*) from public.work_logs w
       where w.employer_id = s.employer_id and w.voided_at is null
         and w.attendance <> 'absent'
         and w.work_date between s.period_start and s.period_end) as days
  ) x
  where s.id = p_statement_id and s.voided_at is null
$$;

-- ---------- Writes ----------

-- Saves one confirmed command in a single transaction.
-- Calling it again with the same key saves nothing and returns duplicate = true.
create function public.save_entry(
  p_idempotency_key uuid,
  p_intent          text,
  p_source          text,
  p_work            jsonb default null,
  p_payment         jsonb default null,
  p_deduction       jsonb default null,
  p_statement       jsonb default null
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_command uuid;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;

  -- The parts sent must match the intent exactly.
  if (p_work is not null)      <> (p_intent in ('RECORD_WORK', 'RECORD_WORK_AND_PAYMENT'))
  or (p_payment is not null)   <> (p_intent in ('RECORD_PAYMENT', 'RECORD_ADVANCE',
                                                'RECORD_WORK_AND_PAYMENT'))
  or (p_deduction is not null) <> (p_intent = 'RECORD_DEDUCTION')
  or (p_statement is not null) <> (p_intent = 'RECORD_STATEMENT') then
    raise exception 'data does not match intent %', p_intent;
  end if;

  insert into public.voice_commands (idempotency_key, intent, source)
  values (p_idempotency_key, p_intent, p_source)
  on conflict (owner_id, idempotency_key) do nothing
  returning id into v_command;

  if v_command is null then
    select id into v_command from public.voice_commands
    where owner_id = auth.uid() and idempotency_key = p_idempotency_key;
    return jsonb_build_object('command_id', v_command, 'duplicate', true);
  end if;

  if p_work is not null then
    insert into public.work_logs
      (employer_id, command_id, work_date, attendance, daily_rate_paise, overtime_paise)
    values ((p_work ->> 'employer_id')::uuid, v_command, (p_work ->> 'work_date')::date,
            p_work ->> 'attendance', (p_work ->> 'daily_rate_paise')::bigint,
            coalesce((p_work ->> 'overtime_paise')::bigint, 0));
  end if;

  if p_payment is not null then
    insert into public.payments (employer_id, command_id, payment_date, kind, amount_paise)
    values ((p_payment ->> 'employer_id')::uuid, v_command,
            (p_payment ->> 'payment_date')::date,
            case when p_intent = 'RECORD_ADVANCE' then 'advance' else 'wage' end,
            (p_payment ->> 'amount_paise')::bigint);
  end if;

  if p_deduction is not null then
    insert into public.deductions (employer_id, command_id, deduction_date, amount_paise, reason)
    values ((p_deduction ->> 'employer_id')::uuid, v_command,
            (p_deduction ->> 'deduction_date')::date,
            (p_deduction ->> 'amount_paise')::bigint, p_deduction ->> 'reason');
  end if;

  if p_statement is not null then
    insert into public.employer_statements
      (employer_id, command_id, period_start, period_end, stated_earnings_paise)
    values ((p_statement ->> 'employer_id')::uuid, v_command,
            (p_statement ->> 'period_start')::date, (p_statement ->> 'period_end')::date,
            (p_statement ->> 'stated_earnings_paise')::bigint);
  end if;

  return jsonb_build_object('command_id', v_command, 'duplicate', false);
end $$;

-- Undo: cancels every record created by one command.
create function public.void_command(p_command_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  update public.work_logs set voided_at = now()
    where command_id = p_command_id and voided_at is null;
  update public.payments set voided_at = now()
    where command_id = p_command_id and voided_at is null;
  update public.deductions set voided_at = now()
    where command_id = p_command_id and voided_at is null;
  update public.employer_statements set voided_at = now()
    where command_id = p_command_id and voided_at is null;
end $$;

-- Call before each paid AI request. Returns false after 100 requests in a day.
create function public.consume_ai_quota() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    return false;
  end if;
  insert into public.ai_usage as u (owner_id, usage_date, requests)
  values (auth.uid(), (now() at time zone 'Asia/Kolkata')::date, 1)
  on conflict (owner_id, usage_date) do update set requests = u.requests + 1
    where u.requests < 100
  returning requests into v_count;
  return v_count is not null;
end $$;

-- Privacy: removes all of the signed-in worker's app data.
-- Delete the auth user separately from a server function.
create function public.delete_my_data() returns void
language sql security definer set search_path = '' as $$
  delete from public.profiles where id = auth.uid()
$$;

-- ---------- Security ----------

alter table public.profiles            enable row level security;
alter table public.employers           enable row level security;
alter table public.voice_commands      enable row level security;
alter table public.work_logs           enable row level security;
alter table public.payments            enable row level security;
alter table public.deductions          enable row level security;
alter table public.employer_statements enable row level security;
alter table public.audit_logs          enable row level security;
alter table public.ai_usage            enable row level security;

create policy own_profile on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy own_rows on public.employers for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy own_rows on public.voice_commands for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy own_rows on public.work_logs for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy own_rows on public.payments for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy own_rows on public.deductions for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy own_rows on public.employer_statements for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy read_own on public.audit_logs for select to authenticated
  using (owner_id = (select auth.uid()));
-- ai_usage has no policy: only consume_ai_quota() can touch it.

-- Start from nothing, then grant only what the app needs. No direct deletes.
revoke all on
  public.profiles, public.employers, public.voice_commands, public.work_logs,
  public.payments, public.deductions, public.employer_statements, public.audit_logs,
  public.ai_usage, public.employer_balances, public.work_log_dues
from anon, authenticated;

grant select, insert on
  public.profiles, public.employers, public.voice_commands, public.work_logs,
  public.payments, public.deductions, public.employer_statements
to authenticated;
grant update (display_name, occupation, language, consent_version, consented_at)
  on public.profiles to authenticated;
grant update (name, note, default_daily_rate_paise, archived_at)
  on public.employers to authenticated;
grant update (voided_at) on
  public.work_logs, public.payments, public.deductions, public.employer_statements
to authenticated;
grant select on public.audit_logs, public.employer_balances, public.work_log_dues
to authenticated;

revoke execute on function
  public.write_audit(), public.protect_voided(), public.reject_future_date(),
  public.check_discrepancy(uuid),
  public.save_entry(uuid, text, text, jsonb, jsonb, jsonb, jsonb),
  public.void_command(uuid), public.consume_ai_quota(), public.delete_my_data()
from public, anon, authenticated;

grant execute on function
  public.check_discrepancy(uuid),
  public.save_entry(uuid, text, text, jsonb, jsonb, jsonb, jsonb),
  public.void_command(uuid), public.consume_ai_quota(), public.delete_my_data()
to authenticated;

-- Team mode for a mistri: the workers in their team, and each worker's days and payments.
-- A new migration, per rule 10: earlier migrations are applied and stay unchanged.
-- This is the mistri's own record of what they owe their workers; it never touches employer balances.

create table public.crew_members (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  rate_paise  bigint check (rate_paise between 1 and 1000000000),
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  unique (id, owner_id)
);

create table public.crew_entries (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  member_id    uuid not null,
  command_id   uuid,
  kind         text not null check (kind in ('work', 'payment')),
  entry_date   date not null,
  attendance   text check (attendance in ('full', 'half', 'absent')),
  amount_paise bigint not null check (amount_paise between 0 and 1000000000),
  voided_at    timestamptz,
  created_at   timestamptz not null default now(),
  check ((kind = 'work') = (attendance is not null)),
  check (kind = 'work' or amount_paise > 0),
  foreign key (member_id, owner_id) references public.crew_members (id, owner_id),
  foreign key (command_id, owner_id) references public.voice_commands (id, owner_id)
);

-- One active work day per worker per date.
create unique index crew_one_day on public.crew_entries (owner_id, member_id, entry_date)
  where voided_at is null and kind = 'work';
create index crew_by_member on public.crew_entries (owner_id, member_id, entry_date);

create trigger crew_entries_date  before insert on public.crew_entries
  for each row execute function public.reject_future_date('entry_date');
create trigger crew_entries_void  before update on public.crew_entries
  for each row execute function public.protect_voided();
create trigger crew_members_audit after insert or update on public.crew_members
  for each row execute function public.write_audit();
create trigger crew_entries_audit after insert or update on public.crew_entries
  for each row execute function public.write_audit();

alter table public.crew_members enable row level security;
alter table public.crew_entries enable row level security;
create policy own_rows on public.crew_members for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy own_rows on public.crew_entries for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

revoke all on public.crew_members, public.crew_entries from anon, authenticated;
grant select, insert on public.crew_members, public.crew_entries to authenticated;
grant update (name, rate_paise, archived_at) on public.crew_members to authenticated;
grant update (voided_at) on public.crew_entries to authenticated;

alter table public.voice_commands drop constraint voice_commands_intent_check;
alter table public.voice_commands add constraint voice_commands_intent_check check (intent in (
  'RECORD_WORK', 'RECORD_PAYMENT', 'RECORD_ADVANCE', 'RECORD_WORK_AND_PAYMENT',
  'RECORD_DEDUCTION', 'RECORD_STATEMENT', 'RECORD_EXPENSE', 'RECORD_CREW'));

-- save_entry gains p_crew: a team's day (or a payment to one worker) in one confirmed command.
drop function public.save_entry(uuid, text, text, jsonb, jsonb, jsonb, jsonb, jsonb);

create function public.save_entry(
  p_idempotency_key uuid,
  p_intent          text,
  p_source          text,
  p_work            jsonb default null,
  p_payment         jsonb default null,
  p_deduction       jsonb default null,
  p_statement       jsonb default null,
  p_expense         jsonb default null,
  p_crew            jsonb default null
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
  or (p_statement is not null) <> (p_intent = 'RECORD_STATEMENT')
  or (p_expense is not null)   <> (p_intent = 'RECORD_EXPENSE')
  or (p_crew is not null)      <> (p_intent = 'RECORD_CREW') then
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
      (employer_id, command_id, work_date, attendance, daily_rate_paise, overtime_paise,
       pay_basis, units_x10, unit_rate_paise)
    values ((p_work ->> 'employer_id')::uuid, v_command, (p_work ->> 'work_date')::date,
            p_work ->> 'attendance', (p_work ->> 'daily_rate_paise')::bigint,
            coalesce((p_work ->> 'overtime_paise')::bigint, 0),
            coalesce(p_work ->> 'pay_basis', 'day'), (p_work ->> 'units_x10')::integer,
            (p_work ->> 'unit_rate_paise')::bigint);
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

  if p_expense is not null then
    insert into public.expenses (command_id, expense_date, category, amount_paise)
    values (v_command, (p_expense ->> 'expense_date')::date,
            coalesce(p_expense ->> 'category', 'other'), (p_expense ->> 'amount_paise')::bigint);
  end if;

  if p_crew is not null then
    if jsonb_typeof(p_crew) <> 'array' or jsonb_array_length(p_crew) = 0 then
      raise exception 'crew entries must be a non-empty list';
    end if;
    insert into public.crew_entries (member_id, command_id, kind, entry_date, attendance, amount_paise)
    select (item ->> 'member_id')::uuid, v_command, item ->> 'kind', (item ->> 'entry_date')::date,
           item ->> 'attendance', (item ->> 'amount_paise')::bigint
    from jsonb_array_elements(p_crew) as item;
  end if;

  return jsonb_build_object('command_id', v_command, 'duplicate', false);
end $$;

-- Undo also cancels team entries created by the command.
create or replace function public.void_command(p_command_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  update public.work_logs set voided_at = now() where command_id = p_command_id and voided_at is null;
  update public.payments set voided_at = now() where command_id = p_command_id and voided_at is null;
  update public.deductions set voided_at = now() where command_id = p_command_id and voided_at is null;
  update public.employer_statements set voided_at = now() where command_id = p_command_id and voided_at is null;
  update public.expenses set voided_at = now() where command_id = p_command_id and voided_at is null;
  update public.crew_entries set voided_at = now() where command_id = p_command_id and voided_at is null;
end $$;

revoke execute on function public.save_entry(uuid, text, text, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_entry(uuid, text, text, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb)
  to authenticated;

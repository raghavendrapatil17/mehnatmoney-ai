-- Wages beyond a daily rate, and the facts the law uses for payment deadlines.
-- A new migration, per rule 10: earlier migrations are applied and stay unchanged.

-- ---------- Employers ----------

-- How often this employer is meant to pay (Code on Wages deadlines depend on it), and the agreed
-- daily cut while an advance is being repaid. Neither changes a balance.
alter table public.employers
  add column wage_period       text not null default 'day' check (wage_period in ('day', 'week', 'month')),
  add column advance_cut_paise bigint check (advance_cut_paise between 1 and 1000000000);

grant update (wage_period, advance_cut_paise) on public.employers to authenticated;

-- ---------- Piece rate and hourly pay ----------

-- A piece or hourly day is stored as a full day whose wage is units x unit rate (rounded down to
-- whole paise), so earned_paise, balances and dues keep working unchanged. Units are in tenths
-- (7.5 hours = 75); pieces must be whole.
alter table public.work_logs
  add column pay_basis       text not null default 'day' check (pay_basis in ('day', 'piece', 'hour')),
  add column units_x10       integer check (units_x10 between 1 and 1000000),
  add column unit_rate_paise bigint check (unit_rate_paise between 1 and 1000000000),
  add constraint work_logs_units_match check (
    (pay_basis = 'day' and units_x10 is null and unit_rate_paise is null)
    or (pay_basis <> 'day' and attendance = 'full' and units_x10 is not null and unit_rate_paise is not null
        and (pay_basis = 'hour' or units_x10 % 10 = 0)
        and daily_rate_paise = unit_rate_paise * units_x10 / 10));

-- ---------- Writes ----------

-- Same signature and rules as before; work entries may now carry their pay basis and units.
create or replace function public.save_entry(
  p_idempotency_key uuid,
  p_intent          text,
  p_source          text,
  p_work            jsonb default null,
  p_payment         jsonb default null,
  p_deduction       jsonb default null,
  p_statement       jsonb default null,
  p_expense         jsonb default null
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
  or (p_expense is not null)   <> (p_intent = 'RECORD_EXPENSE') then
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

  return jsonb_build_object('command_id', v_command, 'duplicate', false);
end $$;

-- Udhaar (loans): money the worker borrows from a person or shop, and pays back. Kept with the worker's own money
-- (it changes money in hand) and never with an employer (it never changes what an employer owes).
-- A new migration, per rule 10.

alter table public.expenses add column party text check (char_length(party) between 1 and 80);

alter table public.expenses drop constraint expenses_category_check;
alter table public.expenses add constraint expenses_category_check check (category in (
  'food', 'groceries', 'travel', 'rent', 'family', 'phone', 'health', 'other', 'loan'));
-- A loan always says who it is with; nothing else does.
alter table public.expenses add constraint expenses_loan_party check ((category = 'loan') = (party is not null));

alter table public.voice_commands drop constraint voice_commands_intent_check;
alter table public.voice_commands add constraint voice_commands_intent_check check (intent in (
  'RECORD_WORK', 'RECORD_PAYMENT', 'RECORD_ADVANCE', 'RECORD_WORK_AND_PAYMENT',
  'RECORD_DEDUCTION', 'RECORD_STATEMENT', 'RECORD_EXPENSE', 'RECORD_CREW', 'RECORD_INCOME',
  'RECORD_BORROW', 'RECORD_REPAY'));

-- Same signature and rules; RECORD_BORROW (money in) and RECORD_REPAY (money out) save through p_expense.
create or replace function public.save_entry(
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
  or (p_expense is not null)   <> (p_intent in ('RECORD_EXPENSE', 'RECORD_INCOME', 'RECORD_BORROW', 'RECORD_REPAY'))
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
    -- A loan is always category 'loan' with who it is from; other money never carries a party.
    insert into public.expenses (command_id, expense_date, category, amount_paise, flow, party)
    values (v_command, (p_expense ->> 'expense_date')::date,
            case when p_intent in ('RECORD_BORROW', 'RECORD_REPAY') then 'loan'
                 else coalesce(p_expense ->> 'category', 'other') end,
            (p_expense ->> 'amount_paise')::bigint,
            case when p_intent in ('RECORD_INCOME', 'RECORD_BORROW') then 'in' else 'out' end,
            case when p_intent in ('RECORD_BORROW', 'RECORD_REPAY') then nullif(btrim(p_expense ->> 'party'), '') end);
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

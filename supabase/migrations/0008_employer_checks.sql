-- Employer confirmation links and the worker's minimum wage. A new migration, per rule 10.

-- ---------- Minimum wage the worker knows applies to their work ----------
-- Entered by the worker from their state's labour notice; used only to warn when a rate is below it.
alter table public.profiles
  add column min_wage_paise bigint check (min_wage_paise between 1 and 1000000000);
grant update (min_wage_paise) on public.profiles to authenticated;

-- ---------- Employer confirms by link ----------
-- A worker freezes a copy of their records with one employer for chosen dates and sends the employer a secret link.
-- The employer can only read that copy and answer "correct" or "not correct" once. Nothing the employer does changes
-- a balance or any record: the answer is kept next to the copy, with its time.
create table public.employer_checks (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  employer_id   uuid not null,
  token         text not null unique check (token ~ '^[0-9a-f]{64}$'),
  period_from   date not null,
  period_to     date not null,
  worker_name   text check (char_length(worker_name) <= 80),
  employer_name text not null check (char_length(employer_name) <= 80),
  rows          jsonb not null,
  days          int not null,
  earned_paise  bigint not null,
  paid_paise    bigint not null,
  deducted_paise bigint not null,
  pending_paise bigint not null,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '30 days',
  answer        text check (answer in ('correct', 'not_correct')),
  answer_note   text check (char_length(answer_note) <= 300),
  answered_at   timestamptz,
  check (period_from <= period_to),
  check ((answer is null) = (answered_at is null)),
  foreign key (employer_id, owner_id) references public.employers (id, owner_id)
);
create index employer_checks_by_owner on public.employer_checks (owner_id, employer_id, created_at);

alter table public.employer_checks enable row level security;
-- Workers read their own checks. They cannot insert, edit or delete them directly: only through create_employer_check.
create policy read_own on public.employer_checks for select to authenticated using (owner_id = (select auth.uid()));
revoke all on public.employer_checks from anon, authenticated;
grant select on public.employer_checks to authenticated;

-- Makes a check from the worker's own live records (security definer so the copy cannot be forged by the client;
-- it reads only rows owned by the caller).
create function public.create_employer_check(p_employer_id uuid, p_from date, p_to date) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_employer public.employers;
  v_rows jsonb;
  v_token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  if v_owner is null then raise exception 'sign in required'; end if;
  select * into v_employer from public.employers where id = p_employer_id and owner_id = v_owner;
  if not found then raise exception 'employer not found'; end if;
  if p_from > p_to or p_to - p_from > 92 then raise exception 'period must be 1 to 93 days'; end if;
  if (select count(*) from public.employer_checks where owner_id = v_owner and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many checks today';
  end if;

  select coalesce(jsonb_agg(r order by r ->> 'date', r ->> 'kind'), '[]'::jsonb) into v_rows from (
    select jsonb_build_object('date', w.work_date, 'kind', 'work', 'attendance', w.attendance, 'amount', w.earned_paise) as r
      from public.work_logs w where w.owner_id = v_owner and w.employer_id = p_employer_id and w.voided_at is null
        and w.work_date between p_from and p_to
    union all
    select jsonb_build_object('date', p.payment_date, 'kind', case p.kind when 'wage' then 'payment' else 'advance' end, 'amount', p.amount_paise)
      from public.payments p where p.owner_id = v_owner and p.employer_id = p_employer_id and p.voided_at is null
        and p.payment_date between p_from and p_to
    union all
    select jsonb_build_object('date', d.deduction_date, 'kind', 'deduction', 'amount', d.amount_paise)
      from public.deductions d where d.owner_id = v_owner and d.employer_id = p_employer_id and d.voided_at is null
        and d.deduction_date between p_from and p_to
  ) x;
  if jsonb_array_length(v_rows) = 0 then raise exception 'no records in this period'; end if;

  insert into public.employer_checks (owner_id, employer_id, token, period_from, period_to, worker_name, employer_name, rows,
    days, earned_paise, paid_paise, deducted_paise, pending_paise)
  select v_owner, p_employer_id, v_token, p_from, p_to,
    (select display_name from public.profiles where id = v_owner), v_employer.name, v_rows,
    (select count(*) from jsonb_array_elements(v_rows) e where e ->> 'kind' = 'work' and (e ->> 'amount')::bigint > 0),
    (select coalesce(sum((e ->> 'amount')::bigint), 0) from jsonb_array_elements(v_rows) e where e ->> 'kind' = 'work'),
    (select coalesce(sum((e ->> 'amount')::bigint), 0) from jsonb_array_elements(v_rows) e where e ->> 'kind' in ('payment', 'advance')),
    (select coalesce(sum((e ->> 'amount')::bigint), 0) from jsonb_array_elements(v_rows) e where e ->> 'kind' = 'deduction'),
    coalesce((select b.pending_paise from public.employer_balances b where b.employer_id = p_employer_id), 0);
  return v_token;
end $$;

-- What the employer sees through the link: the frozen copy only (no phone number, no other employers). Anyone with the
-- secret token can read it, so the token is 256 random bits and the link expires.
create function public.get_employer_check(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('worker_name', c.worker_name, 'employer_name', c.employer_name, 'period_from', c.period_from,
    'period_to', c.period_to, 'rows', c.rows, 'days', c.days, 'earned_paise', c.earned_paise, 'paid_paise', c.paid_paise,
    'deducted_paise', c.deducted_paise, 'pending_paise', c.pending_paise, 'expires_at', c.expires_at,
    'answer', c.answer, 'answered_at', c.answered_at)
  from public.employer_checks c
  where p_token ~ '^[0-9a-f]{64}$' and c.token = p_token and c.expires_at > now()
$$;

-- The employer's one answer. It cannot be changed afterwards, and it never touches the worker's records.
create function public.answer_employer_check(p_token text, p_answer text, p_note text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_token !~ '^[0-9a-f]{64}$' or p_answer not in ('correct', 'not_correct') or char_length(coalesce(p_note, '')) > 300 then
    raise exception 'invalid answer';
  end if;
  update public.employer_checks set answer = p_answer, answer_note = nullif(btrim(p_note), ''), answered_at = now()
    where token = p_token and answer is null and expires_at > now();
  return found;
end $$;

revoke execute on function public.create_employer_check(uuid, date, date) from public, anon, authenticated;
grant execute on function public.create_employer_check(uuid, date, date) to authenticated;
revoke execute on function public.get_employer_check(text) from public, anon, authenticated;
grant execute on function public.get_employer_check(text) to anon, authenticated;
revoke execute on function public.answer_employer_check(text, text, text) from public, anon, authenticated;
grant execute on function public.answer_employer_check(text, text, text) to anon, authenticated;

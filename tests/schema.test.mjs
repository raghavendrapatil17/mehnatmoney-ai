// Runs the migration in an in-memory Postgres (PGlite) and checks money and security rules.
// Usage: npm install -D @electric-sql/pglite && node --test tests/schema.test.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const db = new PGlite();

// Minimal stand-in for the parts of Supabase that the migration uses.
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`);
// Every migration, in order, as Supabase applies them.
const migrations = new URL('../supabase/migrations/', import.meta.url);
for (const file of readdirSync(migrations).filter((name) => name.endsWith('.sql')).sort()) {
  await db.exec(readFileSync(new URL(file, migrations), 'utf8'));
}

const q = async (sql, params) => (await db.query(sql, params)).rows;

async function signIn(id) {
  await db.exec('reset role');
  await q(`select set_config('request.jwt.claim.sub', $1, false)`, [id]);
  await db.exec('set role authenticated');
}

async function newWorker() {
  const id = randomUUID();
  await db.exec('reset role');
  await q('insert into auth.users values ($1)', [id]);
  await signIn(id);
  await q('insert into profiles (id) values ($1)', [id]);
  return id;
}

async function newEmployer(name, opening = 0) {
  const [r] = await q(
    'insert into employers (name, opening_balance_paise) values ($1,$2) returning id',
    [name, opening]);
  return r.id;
}

async function save(intent, parts, key = randomUUID()) {
  const [r] = await q('select save_entry($1,$2,$3,$4,$5,$6,$7) as r', [
    key, intent, 'tap', parts.work ?? null, parts.payment ?? null,
    parts.deduction ?? null, parts.statement ?? null]);
  return r.r;
}

const work = (employer_id, work_date, extra = {}) =>
  ({ employer_id, work_date, attendance: 'full', daily_rate_paise: 80000, ...extra });
const pay = (employer_id, payment_date, amount_paise) =>
  ({ employer_id, payment_date, amount_paise });
const balance = async (e) =>
  (await q('select * from employer_balances where employer_id=$1', [e]))[0];
const day = (n) => `2026-10-${String(n).padStart(2, '0')}`;

test('CALC-01 earn 800, receive 500, pending 300', async () => {
  await newWorker();
  const e = await newEmployer('Ramesh');
  await save('RECORD_WORK_AND_PAYMENT', { work: work(e, day(1)), payment: pay(e, day(1), 50000) });
  assert.equal(Number((await balance(e)).pending_paise), 30000);
});

test('CALC-02 25 days: shortfall 2000 and pending 4000 are separate', async () => {
  await newWorker();
  const e = await newEmployer('Ramesh');
  for (let i = 1; i <= 25; i++) await save('RECORD_WORK', { work: work(e, day(i)) });
  await save('RECORD_PAYMENT', { payment: pay(e, day(26), 1600000) });
  await save('RECORD_STATEMENT', { statement: {
    employer_id: e, period_start: day(1), period_end: day(31), stated_earnings_paise: 1800000 } });
  const [s] = await q('select id from employer_statements where employer_id=$1', [e]);
  const [r] = await q('select * from check_discrepancy($1)', [s.id]);
  assert.equal(Number(r.expected_paise), 2000000);
  assert.equal(Number(r.shortfall_paise), 200000);
  assert.equal(Number(r.excess_paise), 0);
  assert.equal(Number(r.days_recorded), 25);
  assert.equal(Number((await balance(e)).pending_paise), 400000);
});

test('CALC-03 half day, overtime and absent', async () => {
  await newWorker();
  const e = await newEmployer('A');
  await save('RECORD_WORK', { work: work(e, day(1), { attendance: 'half' }) });
  await save('RECORD_WORK', { work: work(e, day(2), { overtime_paise: 15000 }) });
  await save('RECORD_WORK', { work: work(e, day(3), { attendance: 'absent', daily_rate_paise: null }) });
  await assert.rejects(save('RECORD_WORK', { work: work(e, day(4), { daily_rate_paise: null }) }));
  assert.equal(Number((await balance(e)).earned_paise), 135000);
});

test('CALC-04 advance larger than earnings is shown as advance held', async () => {
  await newWorker();
  const e = await newEmployer('A');
  await save('RECORD_ADVANCE', { payment: pay(e, day(1), 200000) });
  await save('RECORD_WORK', { work: work(e, day(2)) });
  const b = await balance(e);
  assert.equal(Number(b.pending_paise), 0);
  assert.equal(Number(b.advance_held_paise), 120000);
  const [p] = await q('select kind from payments where employer_id=$1', [e]);
  assert.equal(p.kind, 'advance');
});

test('CALC-05 payments clear the opening balance, then the oldest days', async () => {
  await newWorker();
  const e = await newEmployer('A', 10000);
  for (const d of [1, 2, 3]) await save('RECORD_WORK', { work: work(e, day(d)) });
  await save('RECORD_PAYMENT', { payment: pay(e, day(4), 130000) });
  const dues = await q(
    'select due_paise from work_log_dues where employer_id=$1 order by work_date', [e]);
  assert.deepEqual(dues.map((r) => Number(r.due_paise)), [0, 40000, 80000]);
  assert.equal(Number((await balance(e)).pending_paise), 120000);
});

test('CALC-06 agreed deduction reduces pending and expected earnings', async () => {
  await newWorker();
  const e = await newEmployer('A');
  await save('RECORD_WORK', { work: work(e, day(1)) });
  await save('RECORD_DEDUCTION', { deduction: {
    employer_id: e, deduction_date: day(1), amount_paise: 5000 } });
  await save('RECORD_STATEMENT', { statement: {
    employer_id: e, period_start: day(1), period_end: day(1), stated_earnings_paise: 80000 } });
  const [s] = await q('select id from employer_statements where employer_id=$1', [e]);
  const [r] = await q('select * from check_discrepancy($1)', [s.id]);
  assert.equal(Number(r.excess_paise), 5000);
  assert.equal(Number((await balance(e)).pending_paise), 75000);
});

test('SAVE-01 same key twice saves once', async () => {
  await newWorker();
  const e = await newEmployer('A');
  const key = randomUUID();
  const parts = { payment: pay(e, day(1), 50000) };
  assert.equal((await save('RECORD_PAYMENT', parts, key)).duplicate, false);
  assert.equal((await save('RECORD_PAYMENT', parts, key)).duplicate, true);
  assert.equal(Number((await balance(e)).paid_paise), 50000);
});

test('SAVE-02 a failed part saves nothing', async () => {
  await newWorker();
  const e = await newEmployer('A');
  await assert.rejects(save('RECORD_WORK_AND_PAYMENT',
    { work: work(e, day(1)), payment: pay(e, day(1), -5) }));
  assert.equal(Number((await balance(e)).earned_paise), 0);
  assert.equal((await q('select * from voice_commands where owner_id = auth.uid()')).length, 0);
});

test('VOICE combined draft saves and retries with one command and 300 rupees pending', async () => {
  await newWorker();
  const employer = await newEmployer('Ramesh');
  const key = randomUUID();
  const args = [key, 'RECORD_WORK_AND_PAYMENT', 'voice', work(employer, day(1)), pay(employer, day(1), 50000)];
  const sql = 'select save_entry($1::uuid, $2::text, $3::text, $4::jsonb, $5::jsonb) as result';
  const [first] = await q(sql, args);
  const [retry] = await q(sql, args);
  assert.equal(first.result.duplicate, false);
  assert.equal(retry.result.duplicate, true);
  assert.equal(retry.result.command_id, first.result.command_id);
  assert.equal(Number((await balance(employer)).pending_paise), 30000);
  const [command] = await q('select source from voice_commands where id = $1', [first.result.command_id]);
  assert.equal(command.source, 'voice');
});

test('SAVE-03 same day twice, future date and wrong intent are rejected', async () => {
  await newWorker();
  const e = await newEmployer('A');
  await save('RECORD_WORK', { work: work(e, day(1)) });
  await assert.rejects(save('RECORD_WORK', { work: work(e, day(1)) }), /duplicate key/);
  await assert.rejects(save('RECORD_WORK', { work: work(e, '2999-01-01') }), /future/);
  await assert.rejects(save('RECORD_PAYMENT', { work: work(e, day(2)) }), /does not match/);
});

test('SAVE-04 undo cancels the command, allows re-entry, and is audited', async () => {
  await newWorker();
  const e = await newEmployer('A');
  const r = await save('RECORD_WORK_AND_PAYMENT',
    { work: work(e, day(1)), payment: pay(e, day(1), 50000) });
  await q('select void_command($1)', [r.command_id]);
  assert.equal(Number((await balance(e)).pending_paise), 0);
  await assert.rejects(q('update payments set voided_at = null'), /already cancelled/);
  await save('RECORD_WORK', { work: work(e, day(1)) });
  const logs = await q(`select * from audit_logs where action = 'UPDATE'`);
  assert.equal(logs.length, 2);
});

test('SEC-01 another worker cannot see, link to or cancel records', async () => {
  const a = await newWorker();
  const e = await newEmployer('A');
  const r = await save('RECORD_WORK', { work: work(e, day(1)) });
  await newWorker();
  for (const t of ['employers', 'work_logs', 'employer_balances', 'work_log_dues', 'audit_logs']) {
    assert.equal((await q(`select * from ${t}`)).length, 0, t);
  }
  await assert.rejects(save('RECORD_PAYMENT', { payment: pay(e, day(1), 100) }));
  await q('select void_command($1)', [r.command_id]);
  await signIn(a);
  assert.equal(Number((await balance(e)).earned_paise), 80000);
});

test('SEC-02 no deleting, amount editing, audit writing or anonymous access', async () => {
  await newWorker();
  const e = await newEmployer('A');
  await save('RECORD_PAYMENT', { payment: pay(e, day(1), 100) });
  await assert.rejects(q('delete from payments'), /permission denied/);
  await assert.rejects(q('update payments set amount_paise = 1'), /permission denied/);
  await assert.rejects(q('delete from audit_logs'), /permission denied/);
  await assert.rejects(q('select * from ai_usage'), /permission denied/);
  await db.exec('reset role; set role anon');
  await assert.rejects(q('select * from payments'), /permission denied/);
  await assert.rejects(q('select consume_ai_quota()'), /permission denied/);
});

test('SEC-03 AI quota stops after 100 requests', async () => {
  await newWorker();
  for (let i = 0; i < 100; i++) {
    assert.equal((await q('select consume_ai_quota() as ok'))[0].ok, true);
  }
  assert.equal((await q('select consume_ai_quota() as ok'))[0].ok, false);
});

test('PRIV-01 delete_my_data removes only my records', async () => {
  const other = await newWorker();
  await newEmployer('Keep');
  const me = await newWorker();
  const e = await newEmployer('A');
  await save('RECORD_WORK_AND_PAYMENT', { work: work(e, day(1)), payment: pay(e, day(1), 100) });
  await q('select delete_my_data()');
  await db.exec('reset role');
  for (const t of ['employers', 'work_logs', 'payments', 'voice_commands', 'audit_logs']) {
    assert.equal((await q(`select * from ${t} where owner_id = $1`, [me])).length, 0, t);
  }
  assert.equal((await q('select * from employers where owner_id = $1', [other])).length, 1);
});

test('LANG-01 a profile can be Kannada; an unknown language is still refused', async () => {
  const id = await newWorker();
  await q(`update profiles set language = 'kn' where id = $1`, [id]);
  assert.equal((await q('select language from profiles where id = $1', [id]))[0].language, 'kn');
  await assert.rejects(q(`update profiles set language = 'xx' where id = $1`, [id]), /check/);
});

const spend = (expense_date, amount_paise, category = 'groceries') => ({ expense_date, category, amount_paise });
const saveSpend = async (expense, key = randomUUID()) =>
  (await q('select save_entry($1,$2,$3,null,null,null,null,$4) as r', [key, 'RECORD_EXPENSE', 'voice', expense]))[0].r;

test('SPEND-01 spending is saved once, never changes what an employer owes, and can be undone', async () => {
  await newWorker();
  const e = await newEmployer('Ramesh');
  await save('RECORD_PAYMENT', { payment: pay(e, day(1), 50000) });
  const key = randomUUID();
  const first = await saveSpend(spend(day(1), 20000), key);
  assert.equal((await saveSpend(spend(day(1), 20000), key)).duplicate, true);
  const rows = await q('select amount_paise, category from expenses where voided_at is null');
  assert.deepEqual(rows.map((r) => [Number(r.amount_paise), r.category]), [[20000, 'groceries']]);
  assert.equal(Number((await balance(e)).advance_held_paise), 50000);
  await q('select void_command($1)', [first.command_id]);
  assert.equal((await q('select * from expenses where voided_at is null')).length, 0);
});

test('SPEND-02 bad spending is refused: no amount, unknown category, future date, wrong intent', async () => {
  await newWorker();
  await assert.rejects(saveSpend(spend(day(1), 0)), /check/);
  await assert.rejects(saveSpend(spend(day(1), 100, 'lottery')), /check/);
  await assert.rejects(saveSpend(spend('2999-01-01', 100)), /future/);
  await assert.rejects(q('select save_entry($1,$2,$3,null,null,null,null,$4)',
    [randomUUID(), 'RECORD_PAYMENT', 'tap', spend(day(1), 100)]), /does not match/);
});

test('SPEND-03 another worker cannot see my spending; it cannot be deleted or edited', async () => {
  const me = await newWorker();
  await saveSpend(spend(day(2), 5000, 'food'));
  await newWorker();
  assert.equal((await q('select * from expenses')).length, 0);
  await signIn(me);
  await assert.rejects(q('delete from expenses'), /permission/);
  await assert.rejects(q('update expenses set amount_paise = 1'), /permission/);
});

test('PROFILE-01 name, phone, voice and savings goal; a bad phone or voice is refused', async () => {
  const id = await newWorker();
  await q(`update profiles set display_name = 'Raghavendra', phone = '9876543210', voice = 'male',
    savings_goal_paise = 200000 where id = $1`, [id]);
  const [p] = await q('select display_name, phone, voice, savings_goal_paise from profiles where id = $1', [id]);
  assert.deepEqual([p.display_name, p.phone, p.voice, Number(p.savings_goal_paise)], ['Raghavendra', '9876543210', 'male', 200000]);
  await assert.rejects(q(`update profiles set phone = '12345' where id = $1`, [id]), /check/);
  await assert.rejects(q(`update profiles set voice = 'robot' where id = $1`, [id]), /check/);
});

test('PIECE-01 piece and hourly pay: wage is units x rate in whole paise, and balances follow', async () => {
  await newWorker();
  const e = await newEmployer('Ramesh');
  await save('RECORD_WORK', { work: work(e, day(1), { daily_rate_paise: 6000, pay_basis: 'piece', units_x10: 1200, unit_rate_paise: 50 }) });
  await save('RECORD_WORK', { work: work(e, day(2), { daily_rate_paise: 75060, pay_basis: 'hour', units_x10: 75, unit_rate_paise: 10_008 }) });
  const rows = await q('select pay_basis, earned_paise from work_logs order by work_date');
  assert.deepEqual(rows.map((r) => [r.pay_basis, Number(r.earned_paise)]), [['piece', 6000], ['hour', 75060]]);
  assert.equal(Number((await balance(e)).pending_paise), 81060);
});

test('PIECE-02 a wage that does not match units x rate, half pieces, or units on a daily wage are refused', async () => {
  await newWorker();
  const e = await newEmployer('Ramesh');
  await assert.rejects(save('RECORD_WORK', { work: work(e, day(1), { daily_rate_paise: 9999, pay_basis: 'piece', units_x10: 100, unit_rate_paise: 50 }) }), /check/);
  await assert.rejects(save('RECORD_WORK', { work: work(e, day(2), { daily_rate_paise: 75, pay_basis: 'piece', units_x10: 15, unit_rate_paise: 50 }) }), /check/);
  await assert.rejects(save('RECORD_WORK', { work: work(e, day(3), { units_x10: 10, unit_rate_paise: 80000 }) }), /check/);
  await assert.rejects(save('RECORD_WORK', { work: work(e, day(4), { attendance: 'half', daily_rate_paise: 500, pay_basis: 'hour', units_x10: 10, unit_rate_paise: 500 }) }), /check/);
});

test('EMPLOYER-01 wage period and advance cut can be set; unknown periods are refused', async () => {
  await newWorker();
  const e = await newEmployer('Ramesh');
  await q(`update employers set wage_period = 'week', advance_cut_paise = 20000 where id = $1`, [e]);
  const [row] = await q('select wage_period, advance_cut_paise from employers where id = $1', [e]);
  assert.deepEqual([row.wage_period, Number(row.advance_cut_paise)], ['week', 20000]);
  await assert.rejects(q(`update employers set wage_period = 'year' where id = $1`, [e]), /check/);
});

const crewSave = async (items, key = randomUUID()) =>
  (await q('select save_entry($1,$2,$3,null,null,null,null,null,$4) as r', [key, 'RECORD_CREW', 'tap', JSON.stringify(items)]))[0].r;

test('TEAM-01 a mistri records a team day and a payment once; undo cancels the whole day', async () => {
  await newWorker();
  const [a] = await q(`insert into crew_members (name, rate_paise) values ('Raju', 60000) returning id`);
  const [b] = await q(`insert into crew_members (name, rate_paise) values ('Mohan', 50000) returning id`);
  const key = randomUUID();
  const saved = await crewSave([{ member_id: a.id, kind: 'work', entry_date: day(1), attendance: 'full', amount_paise: 60000 },
    { member_id: b.id, kind: 'work', entry_date: day(1), attendance: 'half', amount_paise: 25000 }], key);
  assert.equal((await crewSave([{ member_id: a.id, kind: 'work', entry_date: day(1), attendance: 'full', amount_paise: 60000 }], key)).duplicate, true);
  await crewSave([{ member_id: a.id, kind: 'payment', entry_date: day(2), amount_paise: 40000 }]);
  const rows = await q(`select kind, sum(amount_paise)::int as total from crew_entries where voided_at is null group by kind order by kind`);
  assert.deepEqual(rows.map((r) => [r.kind, r.total]), [['payment', 40000], ['work', 85000]]);
  await q('select void_command($1)', [saved.command_id]);
  assert.equal((await q(`select * from crew_entries where voided_at is null and kind = 'work'`)).length, 0);
});

test('TEAM-02 bad team entries are refused; another worker cannot see or use a team', async () => {
  const me = await newWorker();
  const [a] = await q(`insert into crew_members (name) values ('Raju') returning id`);
  await assert.rejects(crewSave([]), /non-empty/);
  await assert.rejects(crewSave([{ member_id: a.id, kind: 'work', entry_date: day(1), amount_paise: 100 }]), /check/);
  await assert.rejects(crewSave([{ member_id: a.id, kind: 'payment', entry_date: day(1), amount_paise: 0 }]), /check/);
  await crewSave([{ member_id: a.id, kind: 'work', entry_date: day(3), attendance: 'full', amount_paise: 100 }]);
  await assert.rejects(crewSave([{ member_id: a.id, kind: 'work', entry_date: day(3), attendance: 'half', amount_paise: 50 }]), /duplicate|unique/);
  await newWorker();
  assert.equal((await q('select * from crew_members')).length, 0);
  await assert.rejects(crewSave([{ member_id: a.id, kind: 'payment', entry_date: day(1), amount_paise: 100 }]), /violates|foreign/);
  await signIn(me);
  await assert.rejects(q('delete from crew_entries'), /permission/);
});

const batchItem = (key, employer_id, work_date) => ({ p_idempotency_key: key, p_intent: 'RECORD_WORK', p_source: 'voice',
  p_work: { employer_id, work_date, attendance: 'full', daily_rate_paise: 80000 } });

test('BATCH-01 a batch saves all entries or none, and a retried batch saves nothing twice', async () => {
  await newWorker();
  const a = await newEmployer('Ramesh');
  const b = await newEmployer('Suresh');
  const items = [batchItem(randomUUID(), a, day(1)), batchItem(randomUUID(), b, day(1))];
  const first = (await q('select save_batch($1) as r', [JSON.stringify(items)]))[0].r;
  assert.deepEqual(first.map((r) => r.duplicate), [false, false]);
  const again = (await q('select save_batch($1) as r', [JSON.stringify(items)]))[0].r;
  assert.deepEqual(again.map((r) => r.duplicate), [true, true]);
  // The second item is a future date: the whole batch is refused and the first item is not kept.
  const bad = [batchItem(randomUUID(), a, day(2)), batchItem(randomUUID(), b, '2999-01-01')];
  await assert.rejects(q('select save_batch($1)', [JSON.stringify(bad)]), /future/);
  assert.equal((await q('select * from work_logs where work_date = $1', [day(2)])).length, 0);
  await assert.rejects(q('select save_batch($1)', ['[]']), /non-empty/);
  assert.equal(Number((await balance(a)).pending_paise), 80000);
});

test('CHECK-01 an employer check is a frozen copy the employer can read by token and answer once', async () => {
  const me = await newWorker();
  const e = await newEmployer('Ramesh');
  await save('RECORD_WORK_AND_PAYMENT', { work: work(e, day(3)), payment: pay(e, day(3), 30000) });
  await save('RECORD_WORK', { work: work(e, day(4)) });
  const [{ token }] = await q('select create_employer_check($1, $2, $3) as token', [e, day(1), day(10)]);
  assert.match(token, /^[0-9a-f]{64}$/);
  // A later entry does not change the copy already sent.
  await save('RECORD_WORK', { work: work(e, day(5)) });
  await db.exec('reset role');
  await db.exec('set role anon');
  const [{ c }] = await q('select get_employer_check($1) as c', [token]);
  assert.deepEqual([c.days, Number(c.earned_paise), Number(c.paid_paise), c.rows.length, c.employer_name], [2, 160000, 30000, 3, 'Ramesh']);
  assert.equal((await q('select get_employer_check($1) as c', ['0'.repeat(64)]))[0].c, null);
  await assert.rejects(q('select * from employer_checks'), /permission/);
  assert.equal((await q('select answer_employer_check($1, $2, $3) as ok', [token, 'not_correct', 'Paid 500 on 4th']))[0].ok, true);
  assert.equal((await q('select answer_employer_check($1, $2) as ok', [token, 'correct']))[0].ok, false);
  await signIn(me);
  const [row] = await q('select answer, answer_note from employer_checks');
  assert.deepEqual([row.answer, row.answer_note], ['not_correct', 'Paid 500 on 4th']);
  // Balances are untouched by the employer's answer.
  assert.equal(Number((await balance(e)).pending_paise), 210000);
  await assert.rejects(q("update employer_checks set answer = 'correct'"), /permission/);
});

test('CHECK-02 checks cannot be made for another worker\'s employer, an empty period, or with a bad answer', async () => {
  await newWorker();
  const e = await newEmployer('Ramesh');
  await assert.rejects(q('select create_employer_check($1, $2, $3)', [e, day(1), day(2)]), /no records/);
  await save('RECORD_WORK', { work: work(e, day(1)) });
  await assert.rejects(q('select create_employer_check($1, $2, $3)', [e, day(5), day(1)]), /period/);
  const [{ token }] = await q('select create_employer_check($1, $2, $3) as token', [e, day(1), day(2)]);
  await assert.rejects(q('select answer_employer_check($1, $2)', [token, 'maybe']), /invalid/);
  await newWorker();
  await assert.rejects(q('select create_employer_check($1, $2, $3)', [e, day(1), day(2)]), /not found/);
  await q('update profiles set min_wage_paise = 45000');
  await assert.rejects(q('update profiles set min_wage_paise = 0'), /check/);
});

test('INCOME-01 money added is saved once as money in, never changes what an employer owes, and can be undone', async () => {
  await newWorker();
  const e = await newEmployer('Ramesh');
  await save('RECORD_PAYMENT', { payment: pay(e, day(1), 200000) });
  const key = randomUUID();
  const added = (await q('select save_entry($1,$2,$3,null,null,null,null,$4) as r', [key, 'RECORD_INCOME', 'voice',
    { expense_date: day(2), category: 'family', amount_paise: 50000 }]))[0].r;
  assert.equal((await q('select save_entry($1,$2,$3,null,null,null,null,$4) as r', [key, 'RECORD_INCOME', 'voice',
    { expense_date: day(2), category: 'family', amount_paise: 50000 }]))[0].r.duplicate, true);
  await saveSpend(spend(day(3), 20000));
  const rows = await q("select flow, sum(amount_paise)::int as total from expenses where voided_at is null group by flow order by flow");
  assert.deepEqual(rows.map((r) => [r.flow, r.total]), [['in', 50000], ['out', 20000]]);
  assert.equal(Number((await balance(e)).advance_held_paise), 200000);
  await assert.rejects(q('select save_entry($1,$2,$3,null,null,null,null,null) as r', [randomUUID(), 'RECORD_INCOME', 'tap']), /./);
  await q('select void_command($1)', [added.command_id]);
  assert.equal((await q("select * from expenses where voided_at is null and flow = 'in'")).length, 0);
});

test('NOWORK-01 a no-work day is one per date, can be cancelled, and an employer phone must be a mobile number', async () => {
  const me = await newWorker();
  const e = await newEmployer('Ramesh');
  await q("insert into no_work_days (day, reason) values ($1, 'rain')", [day(4)]);
  await assert.rejects(q("insert into no_work_days (day, reason) values ($1, 'sick')", [day(4)]), /duplicate|unique/);
  await assert.rejects(q("insert into no_work_days (day, reason) values ($1, 'party')", [day(5)]), /check/);
  await q('update no_work_days set voided_at = now()');
  await q("insert into no_work_days (day, reason) values ($1, 'sick')", [day(4)]);
  await assert.rejects(q('delete from no_work_days'), /permission/);
  await q("update employers set phone = '9876543210' where id = $1", [e]);
  await assert.rejects(q("update employers set phone = '12345' where id = $1", [e]), /check/);
  await newWorker();
  assert.equal((await q('select * from no_work_days')).length, 0);
  await signIn(me);
});

test('USAGE-01 anonymous counts: only known events as small numbers, one report per code and day, never readable', async () => {
  await newWorker();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const send = (counts, code = 'a1b2c3d4e5f60718', day = today) =>
    q('select record_usage($1, $2, $3, $4) as ok', [code, day, 'android', JSON.stringify(counts)]);
  assert.equal((await send({ voice_understood: 5, manual_entry: 2 }))[0].ok, true);
  assert.equal((await send({ voice_understood: 9 }))[0].ok, false);
  await assert.rejects(send({ salary: 800 }, 'b1b2c3d4e5f60718'), /invalid/);
  await assert.rejects(send({ voice_understood: 'Suresh' }, 'c1b2c3d4e5f60718'), /invalid/);
  await assert.rejects(send({ voice_understood: 1.5 }, 'd1b2c3d4e5f60718'), /invalid/);
  await assert.rejects(send({ saved: 1 }, 'not-a-code'), /invalid/);
  await assert.rejects(send({ saved: 1 }, 'e1b2c3d4e5f60718', '2020-01-01'), /invalid/);
  await assert.rejects(q('select * from usage_counts'), /permission/);
  await db.exec('reset role');
  await db.exec('set role anon');
  await assert.rejects(q('select * from usage_counts'), /permission/);
  await db.exec('reset role');
  const rows = await q('select code, counts from usage_counts');
  assert.deepEqual(rows.map((row) => row.counts), [{ voice_understood: 5, manual_entry: 2 }]);
});

const saveLoan = async (intent, loan, key = randomUUID()) =>
  (await q('select save_entry($1,$2,$3,null,null,null,null,$4) as r', [key, intent, 'voice', loan]))[0].r;

test('LOAN-01 udhaar taken and paid back is saved once with who it is with, never changes what an employer owes, and can be undone', async () => {
  await newWorker();
  const e = await newEmployer('Ramesh');
  await save('RECORD_PAYMENT', { payment: pay(e, day(1), 100000) });
  const key = randomUUID();
  // The category sent is ignored: a loan is always 'loan'.
  const taken = await saveLoan('RECORD_BORROW', { expense_date: day(2), category: 'food', amount_paise: 300000, party: ' Kirana Shop ' }, key);
  assert.equal((await saveLoan('RECORD_BORROW', { expense_date: day(2), amount_paise: 300000, party: 'Kirana Shop' }, key)).duplicate, true);
  await saveLoan('RECORD_REPAY', { expense_date: day(3), amount_paise: 100000, party: 'Kirana Shop' });
  const rows = await q("select flow, category, party, amount_paise::int as amount from expenses where voided_at is null order by flow");
  assert.deepEqual(rows.map((r) => [r.flow, r.category, r.party, r.amount]),
    [['in', 'loan', 'Kirana Shop', 300000], ['out', 'loan', 'Kirana Shop', 100000]]);
  assert.equal(Number((await balance(e)).advance_held_paise), 100000);
  await q('select void_command($1)', [taken.command_id]);
  assert.equal((await q("select * from expenses where voided_at is null and flow = 'in'")).length, 0);
});

test('LOAN-02 a loan needs a name and an amount; spending cannot carry a name or be called a loan', async () => {
  await newWorker();
  await assert.rejects(saveLoan('RECORD_BORROW', { expense_date: day(2), amount_paise: 5000 }), /check/);
  await assert.rejects(saveLoan('RECORD_BORROW', { expense_date: day(2), amount_paise: 5000, party: '   ' }), /check/);
  await assert.rejects(saveLoan('RECORD_REPAY', { expense_date: day(2), amount_paise: 0, party: 'Raju' }), /check/);
  await assert.rejects(saveLoan('RECORD_BORROW', { expense_date: day(2), amount_paise: 5000, party: 'x'.repeat(81) }), /check/);
  await assert.rejects(saveLoan('RECORD_BORROW', { expense_date: '2999-01-01', amount_paise: 5000, party: 'Raju' }), /future/);
  // Spending with a party is stored without it; spending called 'loan' is refused (a loan must name someone).
  await saveSpend({ ...spend(day(2), 5000), party: 'Raju' });
  assert.equal((await q('select party from expenses'))[0].party, null);
  await assert.rejects(saveSpend(spend(day(2), 5000, 'loan')), /check/);
  await assert.rejects(q('select save_entry($1,$2,$3,null,null,null,null,null)', [randomUUID(), 'RECORD_REPAY', 'tap']), /does not match/);
});

const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
const asAnon = async () => { await db.exec('reset role'); await db.exec('set role anon'); };

test('FAMILY-01 a family link shows what employers owe and the last 30 days, read only, and stops when the worker says', async () => {
  const me = await newWorker();
  await q("update profiles set display_name = 'Raju'");
  const e = await newEmployer('Ramesh', 10000);
  const old = await newEmployer('Old Seth');
  await q('update employers set archived_at = now() where id = $1', [old]);
  await save('RECORD_WORK_AND_PAYMENT', { work: work(e, daysAgo(2)), payment: pay(e, daysAgo(2), 30000) });
  await save('RECORD_WORK', { work: work(e, daysAgo(3), { attendance: 'half', daily_rate_paise: 80000 }) });
  await save('RECORD_WORK', { work: work(e, day(1)) }); // more than 30 days ago: owed, but not in the 30-day summary
  await saveLoan('RECORD_BORROW', { expense_date: daysAgo(2), amount_paise: 99900, party: 'Kirana' });
  const [{ token }] = await q('select create_family_link() as token');
  assert.match(token, /^[0-9a-f]{64}$/);
  // Only the hash is stored.
  await db.exec('reset role');
  assert.equal((await q('select count(*)::int as n from family_links where token_hash = $1', [token]))[0].n, 0);

  await asAnon();
  const [{ v }] = await q('select get_family_view($1) as v', [token]);
  assert.equal(v.worker_name, 'Raju');
  assert.deepEqual(v.employers.map((row) => [row.name, Number(row.pending_paise), Number(row.advance_paise)]), [['Ramesh', 180000, 0]]);
  assert.deepEqual([v.days_x2, Number(v.earned_paise), Number(v.received_paise)], [3, 120000, 30000]);
  // Nothing about spending, udhaar, phone numbers or single records.
  assert.ok(!JSON.stringify(v).includes('Kirana'));
  assert.equal((await q('select get_family_view($1) as v', ['0'.repeat(64)]))[0].v, null);
  assert.equal((await q('select get_family_view($1) as v', ['not a token']))[0].v, null);
  await assert.rejects(q('select * from family_links'), /permission/);
  await assert.rejects(q('select create_family_link()'), /permission/);
  await assert.rejects(q('select stop_family_link()'), /permission/);

  // A new link stops the old one; stopping ends every link.
  await signIn(me);
  const [{ token: second }] = await q('select create_family_link() as token');
  await asAnon();
  assert.equal((await q('select get_family_view($1) as v', [token]))[0].v, null);
  assert.notEqual((await q('select get_family_view($1) as v', [second]))[0].v, null);
  await signIn(me);
  await q('select stop_family_link()');
  assert.equal((await q('select count(*)::int as n from family_links where revoked_at is null'))[0].n, 0);
  await asAnon();
  assert.equal((await q('select get_family_view($1) as v', [second]))[0].v, null);
});

test('FAMILY-02 links cannot be written directly, are private to their worker, expire, and go with the account', async () => {
  const me = await newWorker();
  const [{ token }] = await q('select create_family_link() as token');
  await assert.rejects(q("insert into family_links (token_hash) values (repeat('a', 64))"), /permission/);
  await assert.rejects(q('update family_links set revoked_at = null'), /permission/);
  await assert.rejects(q('delete from family_links'), /permission/);
  // A worker can see when their link was made and whether it is on, never the hash.
  assert.equal((await q('select id, expires_at, revoked_at from family_links')).length, 1);
  await assert.rejects(q('select token_hash from family_links'), /permission/);
  await newWorker();
  assert.equal((await q('select id from family_links')).length, 0);
  await q('select stop_family_link()'); // another worker cannot stop my link
  await db.exec('reset role');
  await q("update family_links set expires_at = now() - interval '1 second' where owner_id = $1", [me]);
  await asAnon();
  assert.equal((await q('select get_family_view($1) as v', [token]))[0].v, null);
  await signIn(me);
  await q('select delete_my_data()');
  await db.exec('reset role');
  assert.equal((await q('select count(*)::int as n from family_links where owner_id = $1', [me]))[0].n, 0);
});

test('LOAN-03 udhaar taken as goods on credit is marked; only udhaar taken can be goods', async () => {
  await newWorker();
  await saveLoan('RECORD_BORROW', { expense_date: day(2), amount_paise: 200000, party: 'Kirana', goods: true });
  await saveLoan('RECORD_BORROW', { expense_date: day(2), amount_paise: 50000, party: 'Raju' });
  // A repayment or spending can never be goods, even when the client says so.
  await saveLoan('RECORD_REPAY', { expense_date: day(3), amount_paise: 10000, party: 'Kirana', goods: true });
  await saveSpend({ ...spend(day(3), 5000), goods: true });
  const rows = await q('select party, flow, goods from expenses order by amount_paise desc');
  assert.deepEqual(rows.map((r) => [r.party, r.flow, r.goods]),
    [['Kirana', 'in', true], ['Raju', 'in', false], ['Kirana', 'out', false], [null, 'out', false]]);
  await assert.rejects(q('update expenses set goods = true'), /permission/);
  await assert.rejects(saveLoan('RECORD_BORROW', { expense_date: day(2), amount_paise: 100, party: 'Raju', goods: 'maybe' }), /boolean/);
});

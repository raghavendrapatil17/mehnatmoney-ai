-- Family helper link: a read-only link the worker can share with someone they trust (a son, a daughter, a friend) who
-- reads for them. It shows only what employers owe and a 30-day summary: no phone number, no spending, no udhaar, no
-- day-by-day records. One link at a time; the worker can stop it at any moment, and it stops by itself after 90 days.
-- Only a SHA-256 hash of the secret is stored, so the database never holds a working link. A new migration, per rule 10.

create table public.family_links (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  token_hash  text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '90 days',
  revoked_at  timestamptz
);
create index family_links_by_owner on public.family_links (owner_id, created_at);

alter table public.family_links enable row level security;
-- Workers see whether their link is on. They cannot insert, edit or delete rows directly; only through the functions.
create policy read_own on public.family_links for select to authenticated using (owner_id = (select auth.uid()));
revoke all on public.family_links from anon, authenticated;
grant select (id, created_at, expires_at, revoked_at) on public.family_links to authenticated;

-- A new link. Any link already on is stopped first. Returns the secret once; only its hash is kept.
create function public.create_family_link() returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  if v_owner is null then raise exception 'sign in required'; end if;
  if not exists (select 1 from public.profiles where id = v_owner) then raise exception 'profile required'; end if;
  if (select count(*) from public.family_links where owner_id = v_owner and created_at > now() - interval '1 day') >= 10 then
    raise exception 'too many links today';
  end if;
  update public.family_links set revoked_at = now() where owner_id = v_owner and revoked_at is null;
  insert into public.family_links (owner_id, token_hash)
  values (v_owner, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'));
  return v_token;
end $$;

-- Stops every link of the caller. Nobody can open them afterwards.
create function public.stop_family_link() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sign in required'; end if;
  update public.family_links set revoked_at = now() where owner_id = auth.uid() and revoked_at is null;
end $$;

-- What the family member sees, read live from the worker's records: what each current employer owes (or the advance
-- held), and the last 30 days of work in Asia/Kolkata. Anyone with the secret can read it, so the secret is 256 random
-- bits, it expires, and it can be stopped.
create function public.get_family_view(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_link public.family_links;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into v_link from public.family_links
    where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and revoked_at is null and expires_at > now();
  if not found then return null; end if;
  return jsonb_build_object(
    'worker_name', (select display_name from public.profiles where id = v_link.owner_id),
    'expires_at', v_link.expires_at,
    'as_of', v_today,
    'employers', (select coalesce(jsonb_agg(jsonb_build_object('name', b.name, 'pending_paise', b.pending_paise,
        'advance_paise', b.advance_held_paise) order by b.pending_paise desc, b.name), '[]'::jsonb)
      from public.employer_balances b join public.employers e on e.id = b.employer_id
      where e.owner_id = v_link.owner_id and e.archived_at is null),
    'days_x2', (select coalesce(sum(case w.attendance when 'full' then 2 when 'half' then 1 else 0 end), 0)
      from public.work_logs w where w.owner_id = v_link.owner_id and w.voided_at is null and w.work_date > v_today - 30),
    'earned_paise', (select coalesce(sum(w.earned_paise), 0) from public.work_logs w
      where w.owner_id = v_link.owner_id and w.voided_at is null and w.work_date > v_today - 30),
    'received_paise', (select coalesce(sum(p.amount_paise), 0) from public.payments p
      where p.owner_id = v_link.owner_id and p.voided_at is null and p.payment_date > v_today - 30)
  );
end $$;

revoke execute on function public.create_family_link() from public, anon, authenticated;
grant execute on function public.create_family_link() to authenticated;
revoke execute on function public.stop_family_link() from public, anon, authenticated;
grant execute on function public.stop_family_link() to authenticated;
revoke execute on function public.get_family_view(text) from public, anon, authenticated;
grant execute on function public.get_family_view(text) to anon, authenticated;

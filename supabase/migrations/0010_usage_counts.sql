-- Optional, anonymous usage counts ("Help improve the app", off by default). A new migration, per rule 10.
-- Only counts of a fixed list of events per day, with a random code that changes every month. No account id, names,
-- amounts, employers or words. Nobody can read these rows through the app: only record_usage can add them.

create table public.usage_counts (
  id         uuid primary key default gen_random_uuid(),
  code       text not null check (code ~ '^[0-9a-f]{16}$'),
  day        date not null,
  app        text not null check (app in ('android', 'web')),
  counts     jsonb not null,
  created_at timestamptz not null default now(),
  unique (code, day, app)
);
alter table public.usage_counts enable row level security;
-- No policies and no grants: the table cannot be read or written directly by anon or authenticated users.
revoke all on public.usage_counts from anon, authenticated;

create function public.record_usage(p_code text, p_day date, p_app text, p_counts jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_key text;
  v_value jsonb;
  v_allowed text[] := array['voice_understood', 'voice_unclear', 'manual_entry', 'saved', 'saved_offline', 'upload_refused',
    'spend_added', 'money_added', 'picture_shared', 'report_made', 'team_day', 'rights_asked', 'checkin_used', 'photo_read'];
begin
  if p_code !~ '^[0-9a-f]{16}$' or p_app not in ('android', 'web')
     or p_day > (now() at time zone 'Asia/Kolkata')::date or p_day < (now() at time zone 'Asia/Kolkata')::date - 14
     or jsonb_typeof(p_counts) <> 'object' then
    raise exception 'invalid usage report';
  end if;
  for v_key, v_value in select key, value from jsonb_each(p_counts) loop
    if not (v_key = any (v_allowed)) or jsonb_typeof(v_value) <> 'number' or (v_value)::text !~ '^[0-9]{1,4}$' then
      raise exception 'invalid usage report';
    end if;
  end loop;
  insert into public.usage_counts (code, day, app, counts) values (p_code, p_day, p_app, p_counts)
    on conflict (code, day, app) do nothing;
  return found;
end $$;

revoke execute on function public.record_usage(text, date, text, jsonb) from public, anon, authenticated;
grant execute on function public.record_usage(text, date, text, jsonb) to anon, authenticated;

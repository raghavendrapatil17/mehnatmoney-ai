-- Several confirmed entries (one spoken sentence about two employers, or a register read from a photo) are saved
-- together: all of them or none. A new migration, per rule 10.
-- Each item keeps its own idempotency key, so a retried batch saves nothing twice (rule 4); every item goes through
-- save_entry, so all of its checks (row-level security, dates, amounts, intents) apply unchanged.

create function public.save_batch(p_items jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_item    jsonb;
  v_results jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'batch must be a non-empty list';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'batch is too long';
  end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_results := v_results || jsonb_build_array(public.save_entry(
      (v_item ->> 'p_idempotency_key')::uuid,
      v_item ->> 'p_intent',
      coalesce(v_item ->> 'p_source', 'tap'),
      v_item -> 'p_work',
      v_item -> 'p_payment',
      v_item -> 'p_deduction',
      v_item -> 'p_statement',
      v_item -> 'p_expense',
      v_item -> 'p_crew'));
  end loop;
  return v_results;
end $$;

revoke execute on function public.save_batch(jsonb) from public, anon, authenticated;
grant execute on function public.save_batch(jsonb) to authenticated;

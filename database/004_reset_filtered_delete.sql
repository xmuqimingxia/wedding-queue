-- Installing this function does not delete any guest records.
begin;
create or replace function queue_private.reset_queue(p_confirmation text,p_expected_records jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_changed boolean; v_count bigint;
begin
 if not queue_private.is_admin() then
  raise exception 'Only a queue administrator can reset records' using errcode='42501';
 end if;
 if p_confirmation is distinct from '清空并重置' or jsonb_typeof(p_expected_records) is distinct from 'array' then
  raise exception '重置名单参数无效，请刷新后台后重试' using errcode='22023';
 end if;
 lock table public.queue_tickets in access exclusive mode;
 with supplied as (
  select * from jsonb_to_recordset(p_expected_records) as x(number bigint,name text,created_at timestamptz)
 ), differences as (
  (select number,name,created_at from public.queue_tickets except all select number,name,created_at from supplied)
  union all
  (select number,name,created_at from supplied except all select number,name,created_at from public.queue_tickets)
 ) select exists(select 1 from differences) into v_changed;
 if v_changed then
  raise exception '名单刚刚发生变化，请再次点击“重置名单”' using errcode='P0001';
 end if;
 -- Restrict deletion to the validated snapshot, including when pg-safeupdate is active.
 delete from public.queue_tickets as t
 where t.number in (
  select x.number from jsonb_to_recordset(p_expected_records) as x(number bigint)
 );
 get diagnostics v_count = row_count;
 alter sequence public.queue_tickets_number_seq restart with 1;
 return jsonb_build_object('deleted_count',v_count,'next_number',1);
end;
$$;
notify pgrst, 'reload schema';
commit;

begin;
create or replace function queue_private.reset_queue(p_confirmation text,p_expected_records jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_changed boolean; v_count bigint;
begin
 if not queue_private.is_admin() then
  raise exception 'Only a queue administrator can reset records' using errcode='42501';
 end if;
 if p_confirmation is distinct from '清空并重置' or jsonb_typeof(p_expected_records) is distinct from 'array' then
  raise exception '请先备份名单并输入“清空并重置”' using errcode='22023';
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
  raise exception '名单已发生变化，请重新下载备份后再重置' using errcode='P0001';
 end if;
 select count(*) into v_count from public.queue_tickets;
 delete from public.queue_tickets;
 alter sequence public.queue_tickets_number_seq restart with 1;
 return jsonb_build_object('deleted_count',v_count,'next_number',1);
end;
$$;
revoke all on function queue_private.reset_queue(text,jsonb) from public,anon,authenticated;
grant execute on function queue_private.reset_queue(text,jsonb) to authenticated;
create or replace function public.reset_queue(p_confirmation text,p_expected_records jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
 select queue_private.reset_queue(p_confirmation,p_expected_records);
$$;
revoke all on function public.reset_queue(text,jsonb) from public,anon,authenticated;
grant execute on function public.reset_queue(text,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;

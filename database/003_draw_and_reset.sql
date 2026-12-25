begin;
create or replace function queue_private.reset_queue(p_confirmation text,p_expected_records jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_changed boolean; v_count bigint;
begin
 if not queue_private.is_admin() then
  raise exception 'Only a queue administrator can reset records' using errcode='42501';
 end if;
 if p_confirmation is distinct from '清空并重置' or jsonb_typeof(p_expected_records) is distinct from 'array' then
  raise exception '请输入“清空并重置”' using errcode='22023';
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
  raise exception '名单已发生变化，请重新确认重置' using errcode='P0001';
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


create or replace function queue_private.draw_queue(p_count integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_count bigint; v_winners jsonb;
begin
 if not queue_private.is_admin() then
  raise exception 'Only a queue administrator can draw records' using errcode='42501';
 end if;
 if p_count is null or p_count<1 then
  raise exception '抽取人数必须是大于 0 的整数' using errcode='22023';
 end if;
 lock table public.queue_tickets in share mode;
 select count(*) into v_count from public.queue_tickets;
 if p_count>v_count then
  raise exception '抽取人数不能超过当前名单人数（% 人）',v_count using errcode='22023';
 end if;
 select jsonb_agg(to_jsonb(w)) into v_winners from (
  select number,name,created_at from public.queue_tickets order by pg_catalog.random() limit p_count
 ) w;
 return jsonb_build_object('candidates_count',v_count,'drawn_at',clock_timestamp(),'winners',v_winners);
end;
$$;
revoke all on function queue_private.draw_queue(integer) from public,anon,authenticated;
grant execute on function queue_private.draw_queue(integer) to authenticated;
create or replace function public.draw_queue(p_count integer)
returns jsonb language sql security invoker set search_path = '' as $$
 select queue_private.draw_queue(p_count);
$$;
revoke all on function public.draw_queue(integer) from public,anon,authenticated;
grant execute on function public.draw_queue(integer) to authenticated;
notify pgrst, 'reload schema';
commit;

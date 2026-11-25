begin;
create schema if not exists queue_private;
revoke all on schema queue_private from public, anon, authenticated;
create table queue_private.admins (user_id uuid primary key references auth.users(id) on delete cascade);
alter table queue_private.admins enable row level security;
revoke all on table queue_private.admins from public, anon, authenticated;
grant usage on schema queue_private to anon, authenticated;
create table public.queue_tickets (
  number bigint generated always as identity primary key,
  request_key uuid not null unique,
  name text not null check(char_length(btrim(name)) between 1 and 30 and name !~ '[[:cntrl:]]'),
  created_at timestamptz not null default now()
);
alter table public.queue_tickets enable row level security;
revoke all on table public.queue_tickets from anon, authenticated;
grant select(number,name,created_at) on public.queue_tickets to authenticated;
revoke all on sequence public.queue_tickets_number_seq from anon, authenticated;

create function queue_private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and exists(select 1 from queue_private.admins where user_id=(select auth.uid()));
$$;
revoke all on function queue_private.is_admin() from public, anon, authenticated;
grant execute on function queue_private.is_admin() to authenticated;
create function public.is_queue_admin() returns boolean
language sql stable security invoker set search_path = '' as $$
  select queue_private.is_admin();
$$;
revoke all on function public.is_queue_admin() from public, anon, authenticated;
grant execute on function public.is_queue_admin() to authenticated;
create policy "Admins can read ticket records" on public.queue_tickets
for select to authenticated using ((select public.is_queue_admin()));

create function queue_private.register_guest(p_name text,p_key uuid)
returns table(number bigint,name text,created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if p_key is null or p_name is null or char_length(btrim(p_name)) not between 1 and 30 or p_name ~ '[[:cntrl:]]' then
    raise exception 'Invalid name or request key' using errcode='22023';
  end if;
  -- Serialize retries of this key, then allocate exactly once inside a transaction.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_key::text,0));
  if not exists(select 1 from public.queue_tickets t where t.request_key=p_key) then
    insert into public.queue_tickets(request_key,name) values(p_key,btrim(p_name));
  end if;
  return query select t.number,t.name,t.created_at from public.queue_tickets t where t.request_key=p_key;
end;
$$;
create function queue_private.recover_ticket(p_key uuid)
returns table(number bigint,name text,created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.number,t.name,t.created_at from public.queue_tickets t where t.request_key=p_key;
$$;
revoke all on function queue_private.register_guest(text,uuid) from public, anon, authenticated;
revoke all on function queue_private.recover_ticket(uuid) from public, anon, authenticated;
grant execute on function queue_private.register_guest(text,uuid) to anon, authenticated;
grant execute on function queue_private.recover_ticket(uuid) to anon, authenticated;
create function public.register_guest(p_name text,p_key uuid)
returns table(number bigint,name text,created_at timestamptz)
language sql security invoker set search_path = '' as $$
  select * from queue_private.register_guest(p_name,p_key);
$$;
create function public.recover_ticket(p_key uuid)
returns table(number bigint,name text,created_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select * from queue_private.recover_ticket(p_key);
$$;
revoke all on function public.register_guest(text,uuid) from public, anon, authenticated;
revoke all on function public.recover_ticket(uuid) from public, anon, authenticated;
grant execute on function public.register_guest(text,uuid) to anon, authenticated;
grant execute on function public.recover_ticket(uuid) to anon, authenticated;
commit;

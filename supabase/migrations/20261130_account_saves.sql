-- Durable account preferences and personal sign templates. No service-role key needed.
create or replace function public.signbridge_valid_saves(value jsonb)
returns boolean language sql immutable set search_path = '' as $$
 select jsonb_typeof(value) = 'object'
 and octet_length(value::text) <= 5000000
 and not exists (
   select 1 from jsonb_each(value) as item
   where item.key not like 'signbridge-%' or length(item.key) > 120
      or jsonb_typeof(item.value) <> 'string'
 );
$$;
create table if not exists public.signbridge_account_saves (
 user_id uuid primary key references auth.users(id) on delete cascade,
 "values" jsonb not null default '{}'::jsonb check (public.signbridge_valid_saves("values")),
 updated_at timestamptz not null default now()
);
alter table public.signbridge_account_saves enable row level security;
create policy "Read own SignBridge saves" on public.signbridge_account_saves for select to authenticated using ((select auth.uid()) = user_id);
create policy "Insert own SignBridge saves" on public.signbridge_account_saves for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own SignBridge saves" on public.signbridge_account_saves for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.signbridge_account_saves from anon;
grant select, insert, update on public.signbridge_account_saves to authenticated;

-- Atomic patch prevents two devices overwriting unrelated saved preferences.
create or replace function public.signbridge_patch_saves(changes jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
begin
 if auth.uid() is null then raise exception 'Sign in before saving'; end if;
 if jsonb_typeof(changes) <> 'object' or (select count(*) from jsonb_each(changes)) > 100 then
  raise exception 'Invalid save changes';
 end if;
 if not public.signbridge_valid_saves(jsonb_strip_nulls(changes)) then
  raise exception 'Invalid save values or storage limit reached';
 end if;
 insert into public.signbridge_account_saves(user_id, "values")
 values (auth.uid(), jsonb_strip_nulls(changes))
 on conflict (user_id) do update
 set "values" = jsonb_strip_nulls(signbridge_account_saves."values" || changes), updated_at = now();
end;
$$;
revoke all on function public.signbridge_patch_saves(jsonb) from public, anon;
grant execute on function public.signbridge_patch_saves(jsonb) to authenticated;

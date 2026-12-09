-- RigLog pilot schema for Supabase. Run once in the Supabase SQL Editor.
-- Each company is walled off: a signed-in user can only read and write rows
-- of companies they are a member of (Postgres row-level security).


create table if not exists public.companies (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(name) between 2 and 120),
  join_code  text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text not null default '',
  role       text not null default 'Technician'
             check (role in ('Owner','Technician','Supervisor','Rig Manager','HSE Officer','Company Man')),
  joined_at  timestamptz not null default now(),
  primary key (company_id, user_id)
);

-- One row per app record (equipment, plans, records, workorders, ptws, templates).
create table if not exists public.records (
  company_id uuid not null references public.companies(id) on delete cascade,
  kind       text not null check (kind in ('equipment','plans','records','workorders','ptws','templates','departments','crew','certificates','reports','hazards','sites')),
  id         text not null check (length(id) between 1 and 64),
  data       jsonb not null,
  updated_at bigint not null,            -- device time (ms) of the last edit, for last-write-wins
  updated_by uuid not null default auth.uid(),
  deleted    boolean not null default false,
  server_at  timestamptz not null default now(),  -- server time, used to pull changes
  primary key (company_id, kind, id)
);
create index if not exists records_pull on public.records (company_id, server_at);

-- Membership check used by the policies (security definer avoids policy recursion).
create or replace function public.is_member(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where company_id = cid and user_id = auth.uid());
$$;

-- Last write wins: an older edit arriving late never overwrites a newer one.
create or replace function public.records_lww() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return old;
  end if;
  new.server_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end $$;
drop trigger if exists records_lww on public.records;
create trigger records_lww before insert or update on public.records
for each row execute function public.records_lww();

-- Create a company; the creator becomes its Owner.
create or replace function public.create_company(p_name text, p_member_name text)
returns public.companies language plpgsql security definer set search_path = public as $$
declare c public.companies;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.companies (name, created_by) values (trim(p_name), auth.uid()) returning * into c;
  insert into public.members (company_id, user_id, name, role) values (c.id, auth.uid(), trim(p_member_name), 'Owner');
  return c;
end $$;

-- Join a company with its join code; new members start as Technician.
create or replace function public.join_company(p_code text, p_member_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id into cid from public.companies where join_code = upper(trim(p_code));
  if cid is null then raise exception 'join code not found'; end if;
  insert into public.members (company_id, user_id, name) values (cid, auth.uid(), trim(p_member_name))
  on conflict (company_id, user_id) do update set name = excluded.name;
  return cid;
end $$;

-- Owners set roles for their members.
create or replace function public.set_member_role(p_company uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.members where company_id = p_company and user_id = auth.uid() and role = 'Owner') then
    raise exception 'only the company owner can change roles';
  end if;
  update public.members set role = p_role where company_id = p_company and user_id = p_user;
end $$;

-- Row-level security
alter table public.companies enable row level security;
alter table public.members   enable row level security;
alter table public.records   enable row level security;

drop policy if exists companies_read on public.companies;
create policy companies_read on public.companies for select to authenticated using (public.is_member(id));

drop policy if exists members_read on public.members;
create policy members_read on public.members for select to authenticated using (public.is_member(company_id));
drop policy if exists members_rename_self on public.members;
create policy members_rename_self on public.members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists records_read on public.records;
create policy records_read on public.records for select to authenticated using (public.is_member(company_id));
drop policy if exists records_insert on public.records;
create policy records_insert on public.records for insert to authenticated with check (public.is_member(company_id));
drop policy if exists records_update on public.records;
create policy records_update on public.records for update to authenticated
  using (public.is_member(company_id)) with check (public.is_member(company_id));
-- No delete policy: deletes are soft (deleted = true) so they sync to other devices.

-- Table rights: nothing for anonymous visitors; members can only rename themselves.
revoke all on public.companies, public.members, public.records from anon, authenticated;
grant select on public.companies to authenticated;
grant select on public.members to authenticated;
grant update (name) on public.members to authenticated;
grant select, insert, update on public.records to authenticated;
revoke all on function public.create_company(text, text), public.join_company(text, text),
  public.set_member_role(uuid, uuid, text), public.is_member(uuid) from public, anon;
grant execute on function public.create_company(text, text), public.join_company(text, text),
  public.set_member_role(uuid, uuid, text), public.is_member(uuid) to authenticated;

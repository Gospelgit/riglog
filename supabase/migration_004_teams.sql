-- RigLog migration 004: teams with their own join codes and join requests.
-- A person joins the company with the company code, then joins a team with that team's code,
-- or asks to join and waits for the team lead (or the company owner) to approve.
-- Team membership lives on the server, so nobody can put themselves in a team without a code
-- or an approval. Run once in the SQL Editor.

alter table public.members add column if not exists team text;
alter table public.members add column if not exists team_lead boolean not null default false;

create table if not exists public.team_codes (
  company_id uuid not null references public.companies(id) on delete cascade,
  team       text not null,
  code       text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  primary key (company_id, team)
);
alter table public.team_codes enable row level security;   -- no policies: reached only through the functions below

create table if not exists public.team_requests (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  team       text not null,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null default '',
  message    text not null default '',
  status     text not null default 'pending' check (status in ('pending','approved','declined')),
  created_at timestamptz not null default now()
);
alter table public.team_requests enable row level security;

create or replace function public.is_owner(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where company_id = cid and user_id = auth.uid() and role = 'Owner');
$$;
create or replace function public.is_team_lead(cid uuid, t text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where company_id = cid and user_id = auth.uid() and team = t and team_lead);
$$;

drop policy if exists requests_read on public.team_requests;
create policy requests_read on public.team_requests for select to authenticated
  using (user_id = auth.uid() or public.is_owner(company_id) or public.is_team_lead(company_id, team));

-- Start a new team: the caller becomes its lead and gets the team's code.
create or replace function public.create_team(p_company uuid, p_team text)
returns text language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not is_member(p_company) then raise exception 'not a member of this company'; end if;
  if exists (select 1 from team_codes where company_id = p_company and team = p_team)
     and not is_owner(p_company) then raise exception 'this team already exists: ask its lead for the code'; end if;
  insert into team_codes (company_id, team) values (p_company, p_team) on conflict do nothing;
  update members set team = p_team, team_lead = true where company_id = p_company and user_id = auth.uid();
  select code into c from team_codes where company_id = p_company and team = p_team;
  return c;
end $$;

-- The team's code, for its lead or the owner. Creates one if the team has none yet.
create or replace function public.team_code(p_company uuid, p_team text)
returns text language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not (is_owner(p_company) or is_team_lead(p_company, p_team)) then raise exception 'only the team lead or owner can see the team code'; end if;
  insert into team_codes (company_id, team) values (p_company, p_team) on conflict do nothing;
  select code into c from team_codes where company_id = p_company and team = p_team;
  return c;
end $$;

-- Join a team with its code.
create or replace function public.join_team(p_company uuid, p_code text)
returns text language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not is_member(p_company) then raise exception 'not a member of this company'; end if;
  select team into t from team_codes where company_id = p_company and code = upper(trim(p_code));
  if t is null then raise exception 'team code not found'; end if;
  update members set team = t, team_lead = false where company_id = p_company and user_id = auth.uid();
  update team_requests set status = 'approved' where company_id = p_company and user_id = auth.uid() and status = 'pending';
  return t;
end $$;

-- Ask to join a team without a code.
create or replace function public.request_team(p_company uuid, p_team text, p_message text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_member(p_company) then raise exception 'not a member of this company'; end if;
  update team_requests set status = 'declined' where company_id = p_company and user_id = auth.uid() and status = 'pending';
  insert into team_requests (company_id, team, name, message)
  select p_company, p_team, coalesce((select name from members where company_id = p_company and user_id = auth.uid()), ''), coalesce(p_message, '');
end $$;

-- Team lead or owner approves or declines a request.
create or replace function public.decide_request(p_request uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare r team_requests;
begin
  select * into r from team_requests where id = p_request;
  if r.id is null then raise exception 'request not found'; end if;
  if not (is_owner(r.company_id) or is_team_lead(r.company_id, r.team)) then raise exception 'only the team lead or owner can decide'; end if;
  update team_requests set status = case when p_approve then 'approved' else 'declined' end where id = p_request;
  if p_approve then update members set team = r.team, team_lead = false where company_id = r.company_id and user_id = r.user_id; end if;
end $$;

-- Owner moves someone to a team and/or makes them a team lead.
create or replace function public.set_member_team(p_company uuid, p_user uuid, p_team text, p_lead boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_owner(p_company) then raise exception 'only the company owner can move people between teams'; end if;
  update members set team = nullif(p_team, ''), team_lead = coalesce(p_lead, false) where company_id = p_company and user_id = p_user;
end $$;

revoke all on function public.is_owner(uuid), public.is_team_lead(uuid, text), public.create_team(uuid, text), public.team_code(uuid, text),
  public.join_team(uuid, text), public.request_team(uuid, text, text), public.decide_request(uuid, boolean), public.set_member_team(uuid, uuid, text, boolean) from public, anon;
grant execute on function public.is_owner(uuid), public.is_team_lead(uuid, text), public.create_team(uuid, text), public.team_code(uuid, text),
  public.join_team(uuid, text), public.request_team(uuid, text, text), public.decide_request(uuid, boolean), public.set_member_team(uuid, uuid, text, boolean) to authenticated;
grant select on public.team_requests to authenticated;

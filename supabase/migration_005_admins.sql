-- RigLog migration 005: Admin role, company email rule, and authority levels.
--   Owner  (one person, transferable): everything, including deleting the company,
--          handing over ownership and making or removing Admins.
--   Admin  (HR, finance, operations managers): manage people and teams, approve join
--          requests, see team codes. Cannot delete the company, cannot touch the Owner
--          or other Admins. Not required to be in a team.
--   Team lead: their own team's code and join requests.
-- A company can only be created from a company email address (not Gmail, Yahoo and so on).
-- Run once in the SQL Editor.

alter table public.members drop constraint if exists members_role_check;
alter table public.members add constraint members_role_check
  check (role in ('Owner','Admin','Technician','Supervisor','Rig Manager','HSE Officer','Company Man'));
alter table public.companies add column if not exists email_domain text;

create or replace function public.is_admin(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where company_id = cid and user_id = auth.uid() and role in ('Owner','Admin'));
$$;
create or replace function public.role_of(cid uuid, uid uuid) returns text
language sql stable security definer set search_path = public as $$
  select role from members where company_id = cid and user_id = uid;
$$;

-- Personal email providers that cannot be used to create a company.
create or replace function public.is_free_email(p_email text) returns boolean
language sql immutable as $$
  select lower(split_part(coalesce(p_email, ''), '@', 2)) = any (array[
    'gmail.com','googlemail.com','yahoo.com','yahoo.co.uk','ymail.com','rocketmail.com','outlook.com','hotmail.com','hotmail.co.uk',
    'live.com','msn.com','icloud.com','me.com','mac.com','aol.com','proton.me','protonmail.com','gmx.com','gmx.net','mail.com',
    'zoho.com','zohomail.com','yandex.com','yandex.ru','tutanota.com','hey.com','fastmail.com','qq.com','163.com']) or position('@' in coalesce(p_email, '')) = 0;
$$;

create or replace function public.create_company(p_name text, p_member_name text)
returns public.companies language plpgsql security definer set search_path = public, auth as $$
declare c public.companies; em text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select email into em from auth.users where id = auth.uid();
  if public.is_free_email(em) then raise exception 'use your company email to create a company'; end if;
  insert into public.companies (name, created_by, email_domain) values (trim(p_name), auth.uid(), lower(split_part(em, '@', 2))) returning * into c;
  insert into public.members (company_id, user_id, name, role) values (c.id, auth.uid(), trim(p_member_name), 'Owner');
  return c;
end $$;

-- Roles: Owner sets any role except Owner (use transfer_ownership). Admins set working roles
-- for people who are not Owner or Admin, and cannot make Admins.
create or replace function public.set_member_role(p_company uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare mine text := role_of(p_company, auth.uid()); theirs text := role_of(p_company, p_user);
begin
  if p_role = 'Owner' then raise exception 'use Hand over ownership to change the owner'; end if;
  if mine = 'Owner' then null;
  elsif mine = 'Admin' then
    if theirs in ('Owner','Admin') or p_role = 'Admin' then raise exception 'only the owner can manage admins'; end if;
  else raise exception 'only the owner or an admin can change roles'; end if;
  if p_user = auth.uid() then raise exception 'you cannot change your own role'; end if;
  update members set role = p_role where company_id = p_company and user_id = p_user;
end $$;

create or replace function public.remove_member(p_company uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare mine text := role_of(p_company, auth.uid()); theirs text := role_of(p_company, p_user);
begin
  if p_user = auth.uid() then raise exception 'use Leave company to remove yourself'; end if;
  if mine = 'Owner' then null;
  elsif mine = 'Admin' then
    if theirs in ('Owner','Admin') then raise exception 'only the owner can remove an admin'; end if;
  else raise exception 'only the owner or an admin can remove people'; end if;
  delete from members where company_id = p_company and user_id = p_user;
end $$;

create or replace function public.set_member_team(p_company uuid, p_user uuid, p_team text, p_lead boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin(p_company) then raise exception 'only the owner or an admin can move people between teams'; end if;
  if role_of(p_company, auth.uid()) = 'Admin' and role_of(p_company, p_user) = 'Owner' then raise exception 'only the owner can change their own team'; end if;
  update members set team = nullif(p_team, ''), team_lead = coalesce(p_lead, false) where company_id = p_company and user_id = p_user;
end $$;

create or replace function public.team_code(p_company uuid, p_team text)
returns text language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not (is_admin(p_company) or is_team_lead(p_company, p_team)) then raise exception 'only the team lead, an admin or the owner can see the team code'; end if;
  insert into team_codes (company_id, team) values (p_company, p_team) on conflict do nothing;
  select code into c from team_codes where company_id = p_company and team = p_team;
  return c;
end $$;

create or replace function public.decide_request(p_request uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare r team_requests;
begin
  select * into r from team_requests where id = p_request;
  if r.id is null then raise exception 'request not found'; end if;
  if not (is_admin(r.company_id) or is_team_lead(r.company_id, r.team)) then raise exception 'only the team lead, an admin or the owner can decide'; end if;
  update team_requests set status = case when p_approve then 'approved' else 'declined' end where id = p_request;
  if p_approve then update members set team = r.team, team_lead = false where company_id = r.company_id and user_id = r.user_id; end if;
end $$;

drop policy if exists requests_read on public.team_requests;
create policy requests_read on public.team_requests for select to authenticated
  using (user_id = auth.uid() or public.is_admin(company_id) or public.is_team_lead(company_id, team));

revoke all on function public.is_admin(uuid), public.role_of(uuid, uuid) from public, anon;
grant execute on function public.is_admin(uuid), public.role_of(uuid, uuid), public.is_free_email(text) to authenticated;
-- delete_company and transfer_ownership stay Owner only (migration 003).

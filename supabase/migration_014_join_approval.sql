-- RigLog migration 014 (v2): personal emails need approval.
-- Company email (the company's domain, or an extra domain the Owner adds): straight in.
-- Personal email (Gmail, Yahoo and so on): can sign in, but sees nothing of the company until
-- the Owner or an Admin approves them. The Owner can instead choose "company email only".
-- Safe to run whether or not the earlier contractor version of 014 was run. Run after 013.

-- Undo the earlier contractor version if it was run
drop trigger if exists members_no_contractor_admin on public.members;
drop function if exists public.no_contractor_admin();
drop function if exists public.set_access_until(uuid, uuid, date);
alter table public.members drop column if exists contractor;
alter table public.members drop column if exists access_until;

alter table public.companies add column if not exists join_policy text;
alter table public.companies drop constraint if exists companies_join_policy_check;
update public.companies set join_policy = 'approve_personal' where join_policy is null or join_policy not in ('approve_personal', 'company_only');
alter table public.companies alter column join_policy set default 'approve_personal';
alter table public.companies alter column join_policy set not null;
alter table public.companies add constraint companies_join_policy_check check (join_policy in ('approve_personal', 'company_only'));
alter table public.companies add column if not exists extra_domains text[] not null default '{}';
-- Everyone already in a company stays approved.
alter table public.members add column if not exists approved boolean not null default true;

create or replace function public.is_staff_email(cid uuid, p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from companies c where c.id = cid and position('@' in coalesce(p_email, '')) > 0
    and (lower(split_part(p_email, '@', 2)) = c.email_domain or lower(split_part(p_email, '@', 2)) = any (c.extra_domains)));
$$;

-- Someone waiting for approval is not yet a member: no records, no files, no team.
create or replace function public.is_member(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where company_id = cid and user_id = auth.uid() and approved);
$$;
drop policy if exists members_read_self on public.members;
create policy members_read_self on public.members for select to authenticated using (user_id = auth.uid());

create or replace function public.can_see_team_files(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members m
    where m.company_id = public.path_company(p) and m.user_id = auth.uid() and m.approved
      and (split_part(p, '/', 2) = '_none' or m.team = split_part(p, '/', 2)
           or m.role in ('Owner','Admin','Rig Manager','Company Man'))
  );
$$;

-- Look up a company by code before joining, so the app can say whether approval is needed.
drop function if exists public.company_by_code(text);
create function public.company_by_code(p_code text)
returns table (name text, domain text, staff boolean, allowed boolean) language plpgsql security definer set search_path = public, auth as $$
declare c public.companies; em text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into c from companies where join_code = upper(trim(p_code));
  if c.id is null then raise exception 'join code not found'; end if;
  select email into em from auth.users where id = auth.uid();
  return query select c.name, c.email_domain, public.is_staff_email(c.id, em),
    public.is_staff_email(c.id, em) or c.join_policy = 'approve_personal';
end $$;

create or replace function public.join_company(p_code text, p_member_name text)
returns uuid language plpgsql security definer set search_path = public, auth as $$
declare c public.companies; em text; staff boolean;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into c from public.companies where join_code = upper(trim(p_code));
  if c.id is null then raise exception 'join code not found'; end if;
  select email into em from auth.users where id = auth.uid();
  staff := public.is_staff_email(c.id, em);
  if not staff and c.join_policy = 'company_only' then
    raise exception 'company email only: % accepts only @% emails', c.name, c.email_domain;
  end if;
  insert into public.members (company_id, user_id, name, approved) values (c.id, auth.uid(), trim(p_member_name), staff)
  on conflict (company_id, user_id) do update set name = excluded.name;
  return c.id;
end $$;

-- Owner or Admin approves (or declines, which removes the request).
create or replace function public.approve_member(p_company uuid, p_user uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if role_of(p_company, auth.uid()) not in ('Owner','Admin') or not is_member(p_company) then
    raise exception 'only the owner or an admin can approve people';
  end if;
  if not exists (select 1 from members where company_id = p_company and user_id = p_user and not approved) then
    raise exception 'nobody waiting with that id';
  end if;
  if p_approve then update members set approved = true where company_id = p_company and user_id = p_user;
  else delete from members where company_id = p_company and user_id = p_user; end if;
end $$;

-- People waiting for approval, with their email so the approver knows who they are. Owner and Admins only.
create or replace function public.waiting_members(p_company uuid)
returns table (user_id uuid, name text, email text, joined_at timestamptz) language plpgsql security definer set search_path = public, auth as $$
begin
  if role_of(p_company, auth.uid()) not in ('Owner','Admin') or not is_member(p_company) then return; end if;
  return query select m.user_id, m.name, u.email::text, m.joined_at from members m join auth.users u on u.id = m.user_id
    where m.company_id = p_company and not m.approved order by m.joined_at;
end $$;

create or replace function public.set_join_rules(p_company uuid, p_policy text, p_domains text[])
returns void language plpgsql security definer set search_path = public as $$
declare d text; clean text[] := '{}';
begin
  if role_of(p_company, auth.uid()) is distinct from 'Owner' then raise exception 'only the owner can change who can join'; end if;
  foreach d in array coalesce(p_domains, '{}') loop
    d := lower(trim(both ' @' from d));
    if d = '' then continue; end if;
    if d !~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' then raise exception 'not a valid domain: %', d; end if;
    if public.is_free_email('x@' || d) then raise exception '% is a personal email service, not a company domain', d; end if;
    if not d = any (clean) then clean := clean || d; end if;
  end loop;
  update companies set join_policy = p_policy, extra_domains = clean where id = p_company;
  -- anyone waiting whose email is on a newly added domain gets in
  update members m set approved = true from auth.users u
   where m.company_id = p_company and m.user_id = u.id and not m.approved and public.is_staff_email(p_company, u.email);
end $$;

revoke all on function public.company_by_code(text), public.set_join_rules(uuid, text, text[]), public.approve_member(uuid, uuid, boolean) from public, anon;
grant execute on function public.company_by_code(text), public.set_join_rules(uuid, text, text[]), public.approve_member(uuid, uuid, boolean) to authenticated;
revoke all on function public.waiting_members(uuid) from public, anon;
grant execute on function public.waiting_members(uuid) to authenticated;

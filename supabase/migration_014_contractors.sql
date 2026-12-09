-- RigLog migration 014: staff and contractors.
-- Staff join with the company's email domain (or an extra domain the Owner adds).
-- Anyone else joins as a contractor, if the company allows contractors (the default).
-- Contractors can't be Admin or Owner. Their access can end on a date; after it, they lose access
-- but everything they logged stays. Run once in the SQL Editor, after 013.

alter table public.companies add column if not exists join_policy text not null default 'staff_and_contractors'
  check (join_policy in ('staff_and_contractors', 'company_only'));
alter table public.companies add column if not exists extra_domains text[] not null default '{}';
alter table public.members add column if not exists contractor boolean not null default false;
alter table public.members add column if not exists access_until date;

-- Staff email = the company's own domain or one of its extra domains.
create or replace function public.is_staff_email(cid uuid, p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from companies c where c.id = cid and position('@' in coalesce(p_email, '')) > 0
    and (lower(split_part(p_email, '@', 2)) = c.email_domain or lower(split_part(p_email, '@', 2)) = any (c.extra_domains)));
$$;

-- A member whose access end date has passed no longer counts as a member.
create or replace function public.is_member(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where company_id = cid and user_id = auth.uid()
    and (access_until is null or access_until >= current_date));
$$;
-- People can always read their own membership row, so the app can say when access has ended.
drop policy if exists members_read_self on public.members;
create policy members_read_self on public.members for select to authenticated using (user_id = auth.uid());

create or replace function public.can_see_team_files(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members m
    where m.company_id = public.path_company(p) and m.user_id = auth.uid()
      and (m.access_until is null or m.access_until >= current_date)
      and (split_part(p, '/', 2) = '_none' or m.team = split_part(p, '/', 2)
           or m.role in ('Owner','Admin','Rig Manager','Company Man'))
  );
$$;

-- Look up a company by its code before joining, so the app can say "staff" or "contractor" first.
create or replace function public.company_by_code(p_code text)
returns table (name text, domain text, staff boolean, allowed boolean) language plpgsql security definer set search_path = public, auth as $$
declare c public.companies; em text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into c from companies where join_code = upper(trim(p_code));
  if c.id is null then raise exception 'join code not found'; end if;
  select email into em from auth.users where id = auth.uid();
  return query select c.name, c.email_domain, public.is_staff_email(c.id, em),
    public.is_staff_email(c.id, em) or c.join_policy = 'staff_and_contractors';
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
  insert into public.members (company_id, user_id, name, contractor) values (c.id, auth.uid(), trim(p_member_name), not staff)
  on conflict (company_id, user_id) do update set name = excluded.name;
  return c.id;
end $$;

-- Owner sets who can join and the extra staff domains. Free email domains can't be staff domains.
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
  -- people on a newly added staff domain become staff
  update members m set contractor = false, access_until = null from auth.users u
   where m.company_id = p_company and m.user_id = u.id and m.contractor and public.is_staff_email(p_company, u.email);
end $$;

-- End date for a contractor: Owner, Admin, or the lead of the contractor's team. Null = no end date.
create or replace function public.set_access_until(p_company uuid, p_user uuid, p_until date)
returns void language plpgsql security definer set search_path = public as $$
declare mine text := role_of(p_company, auth.uid()); m members;
begin
  select * into m from members where company_id = p_company and user_id = p_user;
  if m.user_id is null then raise exception 'not a member'; end if;
  if not m.contractor then raise exception 'end dates are only for contractors'; end if;
  if not (mine in ('Owner','Admin') or exists (select 1 from members l where l.company_id = p_company and l.user_id = auth.uid()
          and l.team_lead and l.team = m.team and (l.access_until is null or l.access_until >= current_date))) then
    raise exception 'only the owner, an admin or the contractor''s team lead can set an end date';
  end if;
  update members set access_until = p_until where company_id = p_company and user_id = p_user;
end $$;

-- Contractors can't be made Admin or Owner.
create or replace function public.no_contractor_admin() returns trigger language plpgsql as $$
begin
  if new.contractor and new.role in ('Owner','Admin') then raise exception 'contractors cannot be Admin or Owner'; end if;
  return new;
end $$;
drop trigger if exists members_no_contractor_admin on public.members;
create trigger members_no_contractor_admin before insert or update of role, contractor on public.members
  for each row execute function public.no_contractor_admin();

-- Everyone who joined before this migration: mark people outside the company's domain as contractors.
update public.members m set contractor = true from auth.users u, public.companies c
 where m.user_id = u.id and c.id = m.company_id and m.role not in ('Owner','Admin') and not public.is_staff_email(c.id, u.email);

revoke all on function public.company_by_code(text), public.set_join_rules(uuid, text, text[]), public.set_access_until(uuid, uuid, date) from public, anon;
grant execute on function public.company_by_code(text), public.set_join_rules(uuid, text, text[]), public.set_access_until(uuid, uuid, date) to authenticated;

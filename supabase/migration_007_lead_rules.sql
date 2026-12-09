-- RigLog migration 007: a team lead must hand over before leaving the team or the company.
-- Hardwired on the server: joining or creating another team, being moved by an approved
-- request, leaving the company, deleting the account, or being removed all fail while the
-- person still leads a team that has other members. Admins and the Owner can appoint a new
-- lead at any time (transfer_team_lead, migration 006). Run once in the SQL Editor.

-- True when the person leads a team that still has other members.
create or replace function public.lead_must_hand_over(cid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members m where m.company_id = cid and m.user_id = uid and m.team_lead
    and exists (select 1 from members o where o.company_id = cid and o.team = m.team and o.user_id <> uid));
$$;

create or replace function public.join_team(p_company uuid, p_code text)
returns text language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not is_member(p_company) then raise exception 'not a member of this company'; end if;
  select team into t from team_codes where company_id = p_company and code = upper(trim(p_code));
  if t is null then raise exception 'team code not found'; end if;
  if t is distinct from (select team from members where company_id = p_company and user_id = auth.uid())
     and lead_must_hand_over(p_company, auth.uid()) then raise exception 'hand over team lead before changing team'; end if;
  update members set team = t, team_lead = (team = t and team_lead) where company_id = p_company and user_id = auth.uid();
  update team_requests set status = 'approved' where company_id = p_company and user_id = auth.uid() and status = 'pending';
  return t;
end $$;

create or replace function public.create_team(p_company uuid, p_team text)
returns text language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not is_member(p_company) then raise exception 'not a member of this company'; end if;
  if exists (select 1 from team_codes where company_id = p_company and team = p_team)
     and not is_owner(p_company) then raise exception 'this team already exists: ask its lead for the code'; end if;
  if lead_must_hand_over(p_company, auth.uid()) then raise exception 'hand over team lead before changing team'; end if;
  insert into team_codes (company_id, team) values (p_company, p_team) on conflict do nothing;
  update members set team = p_team, team_lead = true where company_id = p_company and user_id = auth.uid();
  select code into c from team_codes where company_id = p_company and team = p_team;
  return c;
end $$;

create or replace function public.request_team(p_company uuid, p_team text, p_message text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_member(p_company) then raise exception 'not a member of this company'; end if;
  if lead_must_hand_over(p_company, auth.uid()) then raise exception 'hand over team lead before changing team'; end if;
  update team_requests set status = 'declined' where company_id = p_company and user_id = auth.uid() and status = 'pending';
  insert into team_requests (company_id, team, name, message)
  select p_company, p_team, coalesce((select name from members where company_id = p_company and user_id = auth.uid()), ''), coalesce(p_message, '');
end $$;

create or replace function public.decide_request(p_request uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare r team_requests;
begin
  select * into r from team_requests where id = p_request;
  if r.id is null then raise exception 'request not found'; end if;
  if not (is_admin(r.company_id) or is_team_lead(r.company_id, r.team)) then raise exception 'only the team lead, an admin or the owner can decide'; end if;
  if p_approve and lead_must_hand_over(r.company_id, r.user_id) then raise exception 'this person still leads another team: they must hand over first'; end if;
  update team_requests set status = case when p_approve then 'approved' else 'declined' end where id = p_request;
  if p_approve then update members set team = r.team, team_lead = false where company_id = r.company_id and user_id = r.user_id; end if;
end $$;

create or replace function public.leave_company(p_company uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from members where company_id = p_company and user_id = auth.uid() and role = 'Owner')
     and not exists (select 1 from members where company_id = p_company and user_id <> auth.uid() and role = 'Owner')
     and exists (select 1 from members where company_id = p_company and user_id <> auth.uid()) then
    raise exception 'transfer ownership before leaving';
  end if;
  if lead_must_hand_over(p_company, auth.uid()) then raise exception 'hand over team lead before leaving'; end if;
  delete from members where company_id = p_company and user_id = auth.uid();
  if not exists (select 1 from members where company_id = p_company) then
    delete from companies where id = p_company;
  end if;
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
  if lead_must_hand_over(p_company, p_user) then raise exception 'make someone else team lead before removing this person'; end if;
  delete from members where company_id = p_company and user_id = p_user;
end $$;

revoke all on function public.lead_must_hand_over(uuid, uuid) from public, anon;
grant execute on function public.lead_must_hand_over(uuid, uuid) to authenticated;

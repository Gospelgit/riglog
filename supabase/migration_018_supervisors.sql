-- RigLog migration 018: supervisors manage their team (Caleb and Gospel, 14 Dec).
-- A team's supervisors are its lead and anyone with the Supervisor role in that team.
-- They can see and share the team code, approve or decline "ask to join" requests,
-- and remove people from the team (the person stays in the company). Owner and Admins keep these powers.
-- Run once in the SQL Editor, after 017.

create or replace function public.is_team_supervisor(p_company uuid, p_team text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where company_id = p_company and user_id = auth.uid() and team = p_team
                 and (team_lead or role = 'Supervisor'));
$$;
grant execute on function public.is_team_supervisor(uuid, text) to authenticated;

create or replace function public.team_code(p_company uuid, p_team text)
returns text language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not (is_admin(p_company) or is_team_supervisor(p_company, p_team)) then raise exception 'only the team''s supervisor, an admin or the owner can see the team code'; end if;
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
  if not (is_admin(r.company_id) or is_team_supervisor(r.company_id, r.team)) then raise exception 'only the team''s supervisor, an admin or the owner can decide'; end if;
  if p_approve and lead_must_hand_over(r.company_id, r.user_id) then raise exception 'this person still leads another team: they must hand over first'; end if;
  update team_requests set status = case when p_approve then 'approved' else 'declined' end where id = p_request;
  if p_approve then update members set team = r.team, team_lead = false where company_id = r.company_id and user_id = r.user_id; end if;
end $$;

drop policy if exists requests_read on public.team_requests;
create policy requests_read on public.team_requests for select to authenticated
  using (user_id = auth.uid() or public.is_admin(company_id) or public.is_team_supervisor(company_id, team));

-- Remove someone from a team. They stay in the company and can join or ask to join a team again.
create or replace function public.remove_from_team(p_company uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m members;
begin
  select * into m from members where company_id = p_company and user_id = p_user;
  if m.user_id is null or m.team is null then raise exception 'this person is not in a team'; end if;
  if p_user = auth.uid() then raise exception 'use Change team to leave your own team'; end if;
  if not (is_admin(p_company) or is_team_supervisor(p_company, m.team)) then raise exception 'only the team''s supervisor, an admin or the owner can remove people from the team'; end if;
  if m.team_lead then raise exception 'the team lead can''t be removed: hand over team lead first'; end if;
  if m.role in ('Owner','Admin') then raise exception 'the owner and admins can''t be removed from a team this way'; end if;
  update members set team = null, team_lead = false where company_id = p_company and user_id = p_user;
end $$;
revoke all on function public.remove_from_team(uuid, uuid) from public, anon;
grant execute on function public.remove_from_team(uuid, uuid) to authenticated;

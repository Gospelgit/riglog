-- RigLog migration 006: team lead can only be handed over, never just removed.
-- Every team keeps a lead. The current lead, an Admin or the Owner can hand it to another
-- member of the same team. A lead can't be moved out of their team until they hand over.
-- Run once in the SQL Editor.

create or replace function public.transfer_team_lead(p_company uuid, p_new_lead uuid)
returns void language plpgsql security definer set search_path = public as $$
declare t text;
begin
  select team into t from members where company_id = p_company and user_id = p_new_lead;
  if t is null then raise exception 'that person is not in a team yet'; end if;
  if not (is_admin(p_company) or is_team_lead(p_company, t)) then raise exception 'only the team lead, an admin or the owner can hand over team lead'; end if;
  update members set team_lead = (user_id = p_new_lead) where company_id = p_company and team = t;
end $$;

-- Moving people between teams (Owner or Admin). Lead status is not changed here.
create or replace function public.set_member_team(p_company uuid, p_user uuid, p_team text, p_lead boolean default null)
returns void language plpgsql security definer set search_path = public as $$
declare cur members;
begin
  if not is_admin(p_company) then raise exception 'only the owner or an admin can move people between teams'; end if;
  if role_of(p_company, auth.uid()) = 'Admin' and role_of(p_company, p_user) = 'Owner' then raise exception 'only the owner can change their own team'; end if;
  select * into cur from members where company_id = p_company and user_id = p_user;
  if cur.team_lead and coalesce(cur.team, '') <> coalesce(nullif(p_team, ''), '')
     and exists (select 1 from members where company_id = p_company and team = cur.team and user_id <> p_user) then
    raise exception 'hand over team lead before moving this person';
  end if;
  update members set team = nullif(p_team, ''),
    team_lead = case when coalesce(team, '') = coalesce(nullif(p_team, ''), '') then team_lead
                     else not exists (select 1 from members m2 where m2.company_id = p_company and m2.team = nullif(p_team, '') and m2.team_lead) and nullif(p_team, '') is not null end
  where company_id = p_company and user_id = p_user;
end $$;

revoke all on function public.transfer_team_lead(uuid, uuid) from public, anon;
grant execute on function public.transfer_team_lead(uuid, uuid) to authenticated;

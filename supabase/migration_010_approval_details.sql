-- RigLog migration 010: approval requests carry details, e.g. what happens to a site's
-- equipment (move to another site, keep with no site, or remove too). Run once in the SQL Editor.
alter table public.approvals add column if not exists details jsonb not null default '{}'::jsonb;
drop function if exists public.request_action(uuid, text, text, text);

-- Ask for a big action. Returns the request id, or 'done' when nobody else can approve.
create or replace function public.request_action(p_company uuid, p_action text, p_target text, p_target_name text, p_details jsonb default '{}'::jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare me members; rid uuid;
begin
  select * into me from members where company_id = p_company and user_id = auth.uid();
  if me.user_id is null then raise exception 'not a member of this company'; end if;
  if p_action = 'remove_member' then
    if me.role not in ('Owner','Admin') then raise exception 'only the owner or an admin can remove people'; end if;
    if p_target::uuid = auth.uid() then raise exception 'use Leave company to remove yourself'; end if;
    if role_of(p_company, p_target::uuid) = 'Owner' then raise exception 'the owner cannot be removed'; end if;
    if role_of(p_company, p_target::uuid) = 'Admin' and me.role <> 'Owner' then raise exception 'only the owner can remove an admin'; end if;
    if lead_must_hand_over(p_company, p_target::uuid) then raise exception 'make someone else team lead before removing this person'; end if;
  elsif p_action = 'remove_team' then
    if not (me.role in ('Owner','Admin') or (me.team_lead and me.team = p_target)) then raise exception 'only an admin, the owner or that team''s lead can ask to remove a team'; end if;
  elsif p_action = 'remove_site' then
    if not (me.role in ('Owner','Admin') or me.team_lead) then raise exception 'only team leads, admins or the owner can ask to remove a site'; end if;
  else raise exception 'unknown action'; end if;
  if exists (select 1 from approvals where company_id = p_company and action = p_action and target = p_target and status = 'pending') then
    raise exception 'already waiting for approval';
  end if;
  -- Nobody else can approve: the only Owner/Admin asking acts alone.
  if me.role in ('Owner','Admin') and other_admins(p_company) = 0 then
    if p_action = 'remove_member' then perform do_remove_member(p_company, p_target::uuid, auth.uid()); end if;
    insert into approvals (company_id, action, target, target_name, details, requested_name, status, decided_by, decided_name, decided_at)
    values (p_company, p_action, p_target, coalesce(p_target_name, ''), coalesce(p_details, '{}'::jsonb), me.name, case when p_action = 'remove_member' then 'done' else 'approved' end, auth.uid(), me.name, now());
    return 'done';
  end if;
  insert into approvals (company_id, action, target, target_name, details, requested_name)
  values (p_company, p_action, p_target, coalesce(p_target_name, ''), coalesce(p_details, '{}'::jsonb), me.name) returning id into rid;
  return rid::text;
end $$;

revoke all on function public.request_action(uuid, text, text, text, jsonb) from public, anon;
grant execute on function public.request_action(uuid, text, text, text, jsonb) to authenticated;

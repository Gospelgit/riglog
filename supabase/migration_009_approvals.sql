-- RigLog migration 009: two-person approval for big actions.
-- Removing a site, removing a team or removing a person needs a second person to approve:
-- an Admin or the Owner who is not the person asking. If the asker is the only Owner/Admin
-- in the company, there is nobody to approve, so the action goes ahead with one approval.
-- Removing a person is carried out on the server when approved. Sites and teams are app
-- records, so the approver's app removes them once the server marks the request approved.
-- Run once in the SQL Editor.

create table if not exists public.approvals (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies(id) on delete cascade,
  action         text not null check (action in ('remove_site','remove_team','remove_member')),
  target         text not null,
  target_name    text not null default '',
  requested_by   uuid not null default auth.uid(),
  requested_name text not null default '',
  status         text not null default 'pending' check (status in ('pending','approved','declined','done')),
  decided_by     uuid,
  decided_name   text,
  created_at     timestamptz not null default now(),
  decided_at     timestamptz
);
alter table public.approvals enable row level security;
drop policy if exists approvals_read on public.approvals;
create policy approvals_read on public.approvals for select to authenticated
  using (requested_by = auth.uid() or public.is_admin(company_id));
grant select on public.approvals to authenticated;

create or replace function public.other_admins(cid uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from members where company_id = cid and role in ('Owner','Admin') and user_id <> auth.uid();
$$;

-- Carries out a person's removal with the usual protections.
create or replace function public.do_remove_member(cid uuid, uid uuid, requester uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if role_of(cid, uid) = 'Owner' then raise exception 'the owner cannot be removed'; end if;
  if role_of(cid, uid) = 'Admin' and role_of(cid, requester) <> 'Owner' then raise exception 'only the owner can remove an admin'; end if;
  if lead_must_hand_over(cid, uid) then raise exception 'make someone else team lead before removing this person'; end if;
  delete from members where company_id = cid and user_id = uid;
end $$;

-- Ask for a big action. Returns the request id, or 'done' when nobody else can approve.
create or replace function public.request_action(p_company uuid, p_action text, p_target text, p_target_name text)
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
    insert into approvals (company_id, action, target, target_name, requested_name, status, decided_by, decided_name, decided_at)
    values (p_company, p_action, p_target, coalesce(p_target_name, ''), me.name, case when p_action = 'remove_member' then 'done' else 'approved' end, auth.uid(), me.name, now());
    return 'done';
  end if;
  insert into approvals (company_id, action, target, target_name, requested_name)
  values (p_company, p_action, p_target, coalesce(p_target_name, ''), me.name) returning id into rid;
  return rid::text;
end $$;

-- Second person approves or declines. Must be an Admin or the Owner, and not the asker.
create or replace function public.decide_action(p_id uuid, p_approve boolean)
returns text language plpgsql security definer set search_path = public as $$
declare a approvals; nm text;
begin
  select * into a from approvals where id = p_id;
  if a.id is null then raise exception 'request not found'; end if;
  if not is_admin(a.company_id) then raise exception 'only an admin or the owner can approve'; end if;
  if a.requested_by = auth.uid() then raise exception 'someone else must approve your own request'; end if;
  if a.status <> 'pending' then raise exception 'this request was already decided'; end if;
  select name into nm from members where company_id = a.company_id and user_id = auth.uid();
  if not p_approve then
    update approvals set status = 'declined', decided_by = auth.uid(), decided_name = nm, decided_at = now() where id = p_id;
    return 'declined';
  end if;
  if a.action = 'remove_member' then
    perform do_remove_member(a.company_id, a.target::uuid, a.requested_by);
    update approvals set status = 'done', decided_by = auth.uid(), decided_name = nm, decided_at = now() where id = p_id;
    return 'done';
  end if;
  update approvals set status = 'approved', decided_by = auth.uid(), decided_name = nm, decided_at = now() where id = p_id;
  return 'approved';
end $$;

-- The app marks a site/team removal done after removing the records.
create or replace function public.finish_action(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update approvals set status = 'done' where id = p_id and status = 'approved' and is_admin(company_id);
end $$;

-- Direct removal is replaced by the approval flow.
create or replace function public.remove_member(p_company uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  raise exception 'removing a person needs approval: use request_action';
end $$;

revoke all on function public.other_admins(uuid), public.do_remove_member(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.request_action(uuid, text, text, text), public.decide_action(uuid, boolean), public.finish_action(uuid) from public, anon;
grant execute on function public.request_action(uuid, text, text, text), public.decide_action(uuid, boolean), public.finish_action(uuid) to authenticated;

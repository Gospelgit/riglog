-- RigLog migration 019: working with other companies (Gospel, 20 Dec 2026).
-- Two companies link up (operator and contractor, company and supplier, main contractor and subcontractor).
-- Once linked, one can send the other a job request. The receiver accepts it into its own RigLog as a work order.
-- Both sides see the request's status, the permit summary and a shared comment thread; nothing else crosses over.
-- Who approves the permit is set per request: the requesting company's HSE (default), the receiver's HSE, or both.
-- Everything goes through the functions below; the tables themselves can't be read or written directly.
-- Run once in the SQL Editor, after 018.

create table if not exists public.company_links (
  id             uuid primary key default gen_random_uuid(),
  from_company   uuid not null references public.companies(id) on delete cascade,
  to_company     uuid not null references public.companies(id) on delete cascade,
  relation       text not null check (relation in ('contractor','client','supplier','customer','subcontractor','main contractor')),  -- what to_company is to from_company
  status         text not null default 'pending' check (status in ('pending','active','declined','ended')),
  permit_default text not null default 'requester' check (permit_default in ('requester','receiver','both')),
  requested_by   uuid not null default auth.uid(),
  created_at     timestamptz not null default now(),
  decided_at     timestamptz
);
create table if not exists public.job_requests (
  id              uuid primary key default gen_random_uuid(),
  link_id         uuid not null references public.company_links(id) on delete cascade,
  from_company    uuid not null references public.companies(id) on delete cascade,
  to_company      uuid not null references public.companies(id) on delete cascade,
  title           text not null,
  details         text not null default '',
  site            text not null default '',
  equipment       text not null default '',
  due             text not null default '',
  priority        text not null default 'Medium',
  status          text not null default 'Requested' check (status in ('Requested','Accepted','Declined','In progress','Completed','Verified','Closed','Cancelled')),
  permit_approver text not null default 'requester' check (permit_approver in ('requester','receiver','both')),
  permit          jsonb,          -- summary pushed by the receiver: no, types, hazards, precautions, ppe, valid, description, status
  sig_requester   jsonb,          -- {name, company, at}
  sig_receiver    jsonb,
  wo_no           text not null default '',
  created_by      uuid not null default auth.uid(),
  created_by_name text not null default '',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create table if not exists public.request_messages (
  id          uuid primary key default gen_random_uuid(),
  request_id  uuid not null references public.job_requests(id) on delete cascade,
  company_id  uuid not null references public.companies(id) on delete cascade,
  author      uuid not null default auth.uid(),
  author_name text not null default '',
  body        text not null check (length(body) between 1 and 2000),
  at          timestamptz not null default now()
);
alter table public.company_links enable row level security;
alter table public.job_requests enable row level security;
alter table public.request_messages enable row level security;
-- No policies on purpose: access only through the security-definer functions below.

create or replace function public.my_name(cid uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select name from members where company_id = cid and user_id = auth.uid()), '');
$$;
-- Who can send and accept job requests: the people who can assign work in their company.
create or replace function public.can_assign(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_member(cid) and exists (select 1 from members where company_id = cid and user_id = auth.uid()
    and (role in ('Owner','Admin','Supervisor','Rig Manager','Company Man') or team_lead));
$$;
-- Safety people: HSE Officer role, or anyone in a team whose name reads as a safety team (HSE, HSSE, QHSE, Safety).
create or replace function public.is_safety(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_member(cid) and exists (select 1 from members m where m.company_id = cid and m.user_id = auth.uid()
    and (m.role = 'HSE Officer' or exists (select 1 from records r where r.company_id = cid and r.kind = 'departments' and r.id = m.team
         and not r.deleted and coalesce(r.data->>'name', '') ~* '\m(hse|hsse|qhse|safety)\M')));
$$;
create or replace function public.inverse_relation(r text) returns text language sql immutable as $$
  select case r when 'contractor' then 'client' when 'client' then 'contractor' when 'supplier' then 'customer'
    when 'customer' then 'supplier' when 'subcontractor' then 'main contractor' when 'main contractor' then 'subcontractor' end;
$$;

-- Ask to link with another company, using its company code.
create or replace function public.link_request(p_company uuid, p_code text, p_relation text)
returns uuid language plpgsql security definer set search_path = public as $$
declare other uuid; lid uuid;
begin
  if not is_admin(p_company) then raise exception 'only the owner or an admin can link companies'; end if;
  select id into other from companies where join_code = upper(trim(p_code));
  if other is null then raise exception 'no company has that code'; end if;
  if other = p_company then raise exception 'that is your own company code'; end if;
  if exists (select 1 from company_links where status in ('pending','active')
             and ((from_company = p_company and to_company = other) or (from_company = other and to_company = p_company))) then
    raise exception 'you are already linked with this company, or a request is waiting'; end if;
  insert into company_links (from_company, to_company, relation) values (p_company, other, p_relation) returning id into lid;
  return lid;
end $$;

create or replace function public.link_decide(p_link uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare l company_links;
begin
  select * into l from company_links where id = p_link;
  if l.id is null or l.status <> 'pending' then raise exception 'link request not found'; end if;
  if not is_admin(l.to_company) then raise exception 'only the owner or an admin can accept a link'; end if;
  update company_links set status = case when p_accept then 'active' else 'declined' end, decided_at = now() where id = p_link;
end $$;

-- Either side can end a link at any time. Open requests are cancelled; the receiver keeps its own work orders.
create or replace function public.link_end(p_link uuid)
returns void language plpgsql security definer set search_path = public as $$
declare l company_links;
begin
  select * into l from company_links where id = p_link;
  if l.id is null then raise exception 'link not found'; end if;
  if not (is_admin(l.from_company) or is_admin(l.to_company)) then raise exception 'only the owner or an admin can end a link'; end if;
  update company_links set status = 'ended', decided_at = now() where id = p_link;
  update job_requests set status = 'Cancelled', updated_at = now() where link_id = p_link and status in ('Requested','Accepted','In progress');
end $$;

create or replace function public.link_set_permit_default(p_link uuid, p_value text)
returns void language plpgsql security definer set search_path = public as $$
declare l company_links;
begin
  select * into l from company_links where id = p_link;
  if l.id is null or l.status <> 'active' then raise exception 'link not found'; end if;
  if not (is_admin(l.from_company) or is_admin(l.to_company)) then raise exception 'only the owner or an admin can change this'; end if;
  update company_links set permit_default = p_value where id = p_link;
end $$;

-- Send a job request to a linked company.
create or replace function public.request_create(p_link uuid, p_company uuid, p_title text, p_details text, p_site text,
  p_equipment text, p_due text, p_priority text, p_approver text)
returns uuid language plpgsql security definer set search_path = public as $$
declare l company_links; other uuid; rid uuid;
begin
  select * into l from company_links where id = p_link and status = 'active';
  if l.id is null then raise exception 'you are not linked with that company'; end if;
  if p_company not in (l.from_company, l.to_company) then raise exception 'not your link'; end if;
  if not can_assign(p_company) then raise exception 'only a supervisor, team lead or manager can send job requests'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'give the job a title'; end if;
  other := case when p_company = l.from_company then l.to_company else l.from_company end;
  insert into job_requests (link_id, from_company, to_company, title, details, site, equipment, due, priority, permit_approver, created_by_name)
  values (p_link, p_company, other, trim(p_title), coalesce(p_details, ''), coalesce(p_site, ''), coalesce(p_equipment, ''), coalesce(p_due, ''),
          coalesce(nullif(p_priority, ''), 'Medium'), coalesce(nullif(p_approver, ''), l.permit_default), my_name(p_company))
  returning id into rid;
  return rid;
end $$;

-- The receiver accepts (with its work order number) or declines.
create or replace function public.request_decide(p_request uuid, p_accept boolean, p_wo_no text)
returns void language plpgsql security definer set search_path = public as $$
declare r job_requests;
begin
  select * into r from job_requests where id = p_request;
  if r.id is null or r.status <> 'Requested' then raise exception 'request not found or already decided'; end if;
  if not can_assign(r.to_company) then raise exception 'only a supervisor, team lead or manager can accept job requests'; end if;
  update job_requests set status = case when p_accept then 'Accepted' else 'Declined' end, wo_no = coalesce(p_wo_no, ''), updated_at = now() where id = p_request;
end $$;

-- The receiver keeps the requester up to date: work status and the permit summary.
create or replace function public.request_update(p_request uuid, p_status text, p_permit jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare r job_requests;
begin
  select * into r from job_requests where id = p_request;
  if r.id is null then raise exception 'request not found'; end if;
  if not is_member(r.to_company) then raise exception 'only the company doing the job can update it'; end if;
  if r.status in ('Requested','Declined','Cancelled') then raise exception 'this request is not active'; end if;
  if p_status is not null and p_status not in ('Accepted','In progress','Completed','Verified','Closed') then raise exception 'unknown status'; end if;
  update job_requests set status = coalesce(p_status, status), permit = coalesce(p_permit, permit), updated_at = now() where id = p_request;
end $$;

-- Change who approves the permit. Either company's assigners can change it until the permit is approved.
create or replace function public.request_set_approver(p_request uuid, p_value text)
returns void language plpgsql security definer set search_path = public as $$
declare r job_requests;
begin
  select * into r from job_requests where id = p_request;
  if r.id is null then raise exception 'request not found'; end if;
  if not (can_assign(r.from_company) or can_assign(r.to_company)) then raise exception 'only a supervisor, team lead or manager can change who approves the permit'; end if;
  if r.status in ('Declined','Cancelled','Completed','Verified','Closed') then raise exception 'this request is finished'; end if;
  if (r.permit_approver = 'requester' and r.sig_requester is not null) or (r.permit_approver = 'receiver' and r.sig_receiver is not null)
     or (r.permit_approver = 'both' and r.sig_requester is not null and r.sig_receiver is not null) then
    raise exception 'the permit is already approved, so who approves it can''t change'; end if;
  update job_requests set permit_approver = p_value,
    sig_requester = case when p_value = 'receiver' then null else sig_requester end,
    sig_receiver  = case when p_value = 'requester' then null else sig_receiver end, updated_at = now()
  where id = p_request;
  insert into request_messages (request_id, company_id, author_name, body)
  values (p_request, case when is_member(r.from_company) then r.from_company else r.to_company end,
          my_name(case when is_member(r.from_company) then r.from_company else r.to_company end),
          'Changed who approves the permit to: ' || case p_value when 'requester' then 'the requesting company''s HSE'
            when 'receiver' then 'the HSE of the company doing the job' else 'both companies'' HSE' end);
end $$;

-- A safety person signs the permit for their company. Needs the receiver's permit summary with at least one permit type.
create or replace function public.request_sign(p_request uuid)
returns text language plpgsql security definer set search_path = public as $$
declare r job_requests; sig jsonb; side text;
begin
  select * into r from job_requests where id = p_request;
  if r.id is null then raise exception 'request not found'; end if;
  if r.status not in ('Accepted','In progress') then raise exception 'this request has no permit waiting'; end if;
  if r.permit is null or jsonb_array_length(coalesce(r.permit->'types', '[]'::jsonb)) = 0 then raise exception 'the permit has no permit type yet'; end if;
  if r.permit_approver in ('requester','both') and is_safety(r.from_company) and r.sig_requester is null then side := 'requester';
  elsif r.permit_approver in ('receiver','both') and is_safety(r.to_company) and r.sig_receiver is null then side := 'receiver';
  else raise exception 'only the safety team of the approving company can sign this permit'; end if;
  sig := jsonb_build_object('name', my_name(case side when 'requester' then r.from_company else r.to_company end),
    'company', (select name from companies where id = case side when 'requester' then r.from_company else r.to_company end), 'at', now());
  if side = 'requester' then update job_requests set sig_requester = sig, updated_at = now() where id = p_request;
  else update job_requests set sig_receiver = sig, updated_at = now() where id = p_request; end if;
  return side;
end $$;

create or replace function public.request_cancel(p_request uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r job_requests;
begin
  select * into r from job_requests where id = p_request;
  if r.id is null then raise exception 'request not found'; end if;
  if not can_assign(r.from_company) then raise exception 'only the requesting company can cancel'; end if;
  if r.status not in ('Requested','Accepted','In progress') then raise exception 'this request can no longer be cancelled'; end if;
  update job_requests set status = 'Cancelled', updated_at = now() where id = p_request;
end $$;

create or replace function public.request_message(p_request uuid, p_body text)
returns void language plpgsql security definer set search_path = public as $$
declare r job_requests; cid uuid;
begin
  select * into r from job_requests where id = p_request;
  if r.id is null then raise exception 'request not found'; end if;
  cid := case when is_member(r.from_company) then r.from_company when is_member(r.to_company) then r.to_company end;
  if cid is null then raise exception 'not your request'; end if;
  insert into request_messages (request_id, company_id, author_name, body) values (p_request, cid, my_name(cid), trim(p_body));
  update job_requests set updated_at = now() where id = p_request;
end $$;

-- Everything one company may see about its partners, in one call.
create or replace function public.partner_overview(p_company uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_member(p_company) then raise exception 'not a member of this company'; end if;
  return jsonb_build_object(
    'links', coalesce((select jsonb_agg(jsonb_build_object(
        'id', l.id, 'status', l.status, 'permit_default', l.permit_default, 'outgoing', l.from_company = p_company,
        'other_id', case when l.from_company = p_company then l.to_company else l.from_company end,
        'other_name', (select name from companies where id = case when l.from_company = p_company then l.to_company else l.from_company end),
        'relation', case when l.from_company = p_company then l.relation else inverse_relation(l.relation) end,
        'created_at', l.created_at) order by l.created_at desc)
      from company_links l where (l.from_company = p_company or l.to_company = p_company) and l.status in ('pending','active')), '[]'::jsonb),
    'requests', coalesce((select jsonb_agg(to_jsonb(r) || jsonb_build_object('outgoing', r.from_company = p_company,
        'other_name', (select name from companies where id = case when r.from_company = p_company then r.to_company else r.from_company end),
        'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'mine', m.company_id = p_company, 'author_name', m.author_name,
            'company', (select name from companies where id = m.company_id), 'body', m.body, 'at', m.at) order by m.at)
          from request_messages m where m.request_id = r.id), '[]'::jsonb)) order by r.updated_at desc)
      from (select * from job_requests where from_company = p_company or to_company = p_company order by updated_at desc limit 200) r), '[]'::jsonb));
end $$;

revoke all on function public.link_request(uuid, text, text), public.link_decide(uuid, boolean), public.link_end(uuid),
  public.link_set_permit_default(uuid, text), public.request_create(uuid, uuid, text, text, text, text, text, text, text),
  public.request_decide(uuid, boolean, text), public.request_update(uuid, text, jsonb), public.request_set_approver(uuid, text),
  public.request_sign(uuid), public.request_cancel(uuid), public.request_message(uuid, text), public.partner_overview(uuid) from public, anon;
grant execute on function public.link_request(uuid, text, text), public.link_decide(uuid, boolean), public.link_end(uuid),
  public.link_set_permit_default(uuid, text), public.request_create(uuid, uuid, text, text, text, text, text, text, text),
  public.request_decide(uuid, boolean, text), public.request_update(uuid, text, jsonb), public.request_set_approver(uuid, text),
  public.request_sign(uuid), public.request_cancel(uuid), public.request_message(uuid, text), public.partner_overview(uuid) to authenticated;

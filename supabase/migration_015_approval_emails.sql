-- RigLog migration 015: approval requests are also sent by email (Resend).
-- Every request that needs someone's approval is emailed to the people who can approve it:
--   * someone joined with a personal email  -> the Owner and Admins
--   * someone asked to join a team          -> that team's lead, the Owner and Admins
--   * a two-person approval (remove site / team / person) -> the Owner and Admins, except the asker
-- The email button opens RigLog on the request. Once it is approved or declined, it disappears
-- from the app, and the link says it has already been handled.
--
-- SENDING IS OFF until you set it up (when the product domain is ready):
--   1. In Resend, add and verify the domain, then create an API key.
--   2. In Supabase: Database -> Extensions -> turn on pg_net (if this file could not).
--   3. Run, with your own values:
--        select vault.create_secret('re_your_key_here', 'resend_api_key');
--        update public.email_settings set sender = 'RigLog <approvals@yourdomain.com>', enabled = true;
--   Requests made while sending was off are not emailed later (they are still in the app).
-- Run once in the SQL Editor, after 014.

create extension if not exists pg_net;

create table if not exists public.email_settings (
  id       boolean primary key default true check (id),
  enabled  boolean not null default false,
  sender   text not null default '',
  app_url  text not null default 'https://gospelgit.github.io/riglog/'
);
insert into public.email_settings (id) values (true) on conflict do nothing;
alter table public.email_settings enable row level security;   -- no policies: not readable from the app

-- A log of every approval email, so we can see what was sent and any errors.
create table if not exists public.email_log (
  id          bigint generated always as identity primary key,
  company_id  uuid,
  kind        text not null,
  ref         text not null,
  to_email    text not null,
  subject     text not null,
  created_at  timestamptz not null default now(),
  request_id  bigint,
  skipped     text
);
alter table public.email_log enable row level security;

create or replace function public.esc_html(t text) returns text language sql immutable as $$
  select replace(replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;');
$$;

-- Sends one email through Resend, or just logs it when sending is off.
create or replace function public.send_approval_email(p_company uuid, p_kind text, p_ref text, p_to text, p_subject text, p_line text, p_detail text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare cfg email_settings; key text; link text; html text; rid bigint; co text;
begin
  select * into cfg from email_settings where id;
  select name into co from companies where id = p_company;
  link := cfg.app_url || '?approve=' || p_kind || '.' || p_ref;
  html := '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#14181d">'
    || '<p style="font-size:13px;color:#5b6570;margin:0 0 4px">' || esc_html(co) || '</p>'
    || '<h2 style="margin:0 0 12px;font-size:20px">' || esc_html(p_line) || '</h2>'
    || '<p style="font-size:15px;line-height:1.5">' || esc_html(p_detail) || '</p>'
    || '<p style="margin:22px 0"><a href="' || link || '" style="background:#185FA5;color:#FFFFFF;padding:12px 20px;border-radius:5px;text-decoration:none;font-weight:bold">Open in RigLog to approve or decline</a></p>'
    || '<p style="font-size:12px;color:#5b6570">If someone else has already handled it, the link will say so. You get this email because you can approve requests in '
    || esc_html(co) || '.</p></div>';
  begin select decrypted_secret into key from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  exception when others then key := null; end;
  if not cfg.enabled or key is null or cfg.sender = '' then
    insert into email_log (company_id, kind, ref, to_email, subject, skipped) values (p_company, p_kind, p_ref, p_to, p_subject, 'sending is off');
    return;
  end if;
  select net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || key, 'Content-Type', 'application/json'),
    body := jsonb_build_object('from', cfg.sender, 'to', jsonb_build_array(p_to), 'subject', p_subject, 'html', html)
  ) into rid;
  insert into email_log (company_id, kind, ref, to_email, subject, request_id) values (p_company, p_kind, p_ref, p_to, p_subject, rid);
exception when others then
  -- an email problem must never stop the request itself
  insert into email_log (company_id, kind, ref, to_email, subject, skipped) values (p_company, p_kind, p_ref, p_to, p_subject, 'error: ' || sqlerrm);
end $$;
revoke all on function public.send_approval_email(uuid, text, text, text, text, text, text) from public, anon, authenticated;

-- Emails of the approved Owner and Admins of a company, except one person.
create or replace function public.approver_emails(p_company uuid, p_except uuid, p_team text default null)
returns table (email text) language sql stable security definer set search_path = public, auth as $$
  select distinct u.email::text from members m join auth.users u on u.id = m.user_id
   where m.company_id = p_company and m.approved and m.user_id is distinct from p_except
     and (m.role in ('Owner','Admin') or (p_team is not null and m.team = p_team and m.team_lead));
$$;
revoke all on function public.approver_emails(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.team_name(p_company uuid, p_team text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select data->>'name' from records where company_id = p_company and kind = 'departments' and id = p_team), p_team);
$$;

-- 1. Someone joined with a personal email
create or replace function public.email_on_waiting_member() returns trigger language plpgsql security definer set search_path = public, auth as $$
declare r record; em text;
begin
  if new.approved then return new; end if;
  select email into em from auth.users where id = new.user_id;
  for r in select email from approver_emails(new.company_id, new.user_id) loop
    perform send_approval_email(new.company_id, 'member', new.user_id::text, r.email,
      'Approve ' || coalesce(nullif(new.name, ''), em) || ' to join RigLog',
      coalesce(nullif(new.name, ''), em) || ' wants to join',
      coalesce(nullif(new.name, ''), 'Someone') || ' (' || em || ') joined with a personal email and needs your approval before they can see your company''s work. Approve only people you know.');
  end loop;
  return new;
end $$;
drop trigger if exists members_email_waiting on public.members;
create trigger members_email_waiting after insert on public.members for each row execute function public.email_on_waiting_member();

-- 2. Someone asked to join a team
create or replace function public.email_on_team_request() returns trigger language plpgsql security definer set search_path = public as $$
declare r record; tn text := team_name(new.company_id, new.team);
begin
  if new.status <> 'pending' then return new; end if;
  for r in select email from approver_emails(new.company_id, new.user_id, new.team) loop
    perform send_approval_email(new.company_id, 'team', new.id::text, r.email,
      coalesce(nullif(new.name, ''), 'Someone') || ' asked to join ' || tn,
      coalesce(nullif(new.name, ''), 'Someone') || ' asked to join ' || tn,
      case when new.message <> '' then 'Their message: "' || new.message || '"' else 'They don''t have the team code.' end);
  end loop;
  return new;
end $$;
drop trigger if exists team_requests_email on public.team_requests;
create trigger team_requests_email after insert on public.team_requests for each row execute function public.email_on_team_request();

-- 3. Two-person approvals
create or replace function public.email_on_approval() returns trigger language plpgsql security definer set search_path = public as $$
declare r record; what text := case new.action when 'remove_site' then 'remove the site' when 'remove_team' then 'remove the team' else 'remove' end;
begin
  if new.status <> 'pending' then return new; end if;
  for r in select email from approver_emails(new.company_id, new.requested_by) loop
    perform send_approval_email(new.company_id, 'action', new.id::text, r.email,
      'Approval needed: ' || what || ' ' || new.target_name,
      coalesce(nullif(new.requested_name, ''), 'Someone') || ' wants to ' || what || ' ' || new.target_name,
      'Removals need a second person to approve. Open RigLog to approve or decline.');
  end loop;
  return new;
end $$;
drop trigger if exists approvals_email on public.approvals;
create trigger approvals_email after insert on public.approvals for each row execute function public.email_on_approval();

-- The email link: is this request still waiting? (Owner, Admin or the team lead only)
create or replace function public.request_status(p_kind text, p_ref text)
returns table (waiting boolean, company_id uuid, handled_by text) language plpgsql security definer set search_path = public as $$
begin
  if p_kind = 'member' then
    return query select (not m.approved), m.company_id, null::text from members m
      where m.user_id = p_ref::uuid and role_of(m.company_id, auth.uid()) in ('Owner','Admin') and is_member(m.company_id) limit 1;
  elsif p_kind = 'team' then
    return query select (t.status = 'pending'), t.company_id, null::text from team_requests t where t.id = p_ref::uuid and is_member(t.company_id);
  elsif p_kind = 'action' then
    return query select (a.status = 'pending'), a.company_id, a.decided_name from approvals a where a.id = p_ref::uuid and is_member(a.company_id);
  end if;
end $$;
revoke all on function public.request_status(text, text) from public, anon;
grant execute on function public.request_status(text, text) to authenticated;

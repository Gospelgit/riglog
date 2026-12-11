-- RigLog migration 016: pilot rule. Any email can create a company (Gmail, Yahoo and so on included).
-- If the creator uses a personal email, the company has no "company email" domain, so everyone who joins
-- with the code waits for the Owner or an Admin to approve them (once migration 014 v2 is run).
-- The Owner can add the company's real domain later under More > Who can join.
-- Run once in the SQL Editor. Order doesn't matter; it only needs 005.

create or replace function public.create_company(p_name text, p_member_name text)
returns public.companies language plpgsql security definer set search_path = public, auth as $$
declare c public.companies; em text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select email into em from auth.users where id = auth.uid();
  insert into public.companies (name, created_by, email_domain)
    values (trim(p_name), auth.uid(), case when public.is_free_email(em) then null else lower(split_part(em, '@', 2)) end)
    returning * into c;
  insert into public.members (company_id, user_id, name, role) values (c.id, auth.uid(), trim(p_member_name), 'Owner');
  return c;
end $$;

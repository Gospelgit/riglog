-- RigLog migration 003: manage people.
-- Owners can remove members, hand ownership to someone else, and delete the company.
-- Anyone can leave a company or delete their own account. Run once in the SQL Editor.

-- Owners only. Removes someone from the company (their login stays, but they see nothing).
create or replace function public.remove_member(p_company uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from members where company_id = p_company and user_id = auth.uid() and role = 'Owner') then
    raise exception 'only the company owner can remove people';
  end if;
  if p_user = auth.uid() then raise exception 'use Leave company to remove yourself'; end if;
  delete from members where company_id = p_company and user_id = p_user;
end $$;

-- Owners only. Makes another member the Owner; the current owner takes the role given.
create or replace function public.transfer_ownership(p_company uuid, p_new_owner uuid, p_my_new_role text default 'Supervisor')
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from members where company_id = p_company and user_id = auth.uid() and role = 'Owner') then
    raise exception 'only the company owner can transfer ownership';
  end if;
  if not exists (select 1 from members where company_id = p_company and user_id = p_new_owner) then
    raise exception 'the new owner must already be a member';
  end if;
  if p_new_owner = auth.uid() then raise exception 'choose someone else'; end if;
  update members set role = 'Owner' where company_id = p_company and user_id = p_new_owner;
  update members set role = coalesce(nullif(p_my_new_role, 'Owner'), 'Supervisor') where company_id = p_company and user_id = auth.uid();
end $$;

-- Anyone. An owner must hand over ownership first unless another owner remains.
create or replace function public.leave_company(p_company uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from members where company_id = p_company and user_id = auth.uid() and role = 'Owner')
     and not exists (select 1 from members where company_id = p_company and user_id <> auth.uid() and role = 'Owner')
     and exists (select 1 from members where company_id = p_company and user_id <> auth.uid()) then
    raise exception 'transfer ownership before leaving';
  end if;
  delete from members where company_id = p_company and user_id = auth.uid();
  -- last person out: remove the empty company and its records
  if not exists (select 1 from members where company_id = p_company) then
    delete from companies where id = p_company;
  end if;
end $$;

-- Owners only. Deletes the company with all its members and records. Cannot be undone.
create or replace function public.delete_company(p_company uuid, p_confirm_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from members where company_id = p_company and user_id = auth.uid() and role = 'Owner') then
    raise exception 'only the company owner can delete the company';
  end if;
  if not exists (select 1 from companies where id = p_company and lower(name) = lower(trim(p_confirm_name))) then
    raise exception 'company name does not match';
  end if;
  delete from companies where id = p_company;
end $$;

-- Anyone. Deletes your own login. Leaves each company first (same owner rule as leave_company).
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
declare c uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  for c in select company_id from public.members where user_id = auth.uid() loop
    perform public.leave_company(c);
  end loop;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.remove_member(uuid, uuid), public.transfer_ownership(uuid, uuid, text),
  public.leave_company(uuid), public.delete_company(uuid, text), public.delete_my_account() from public, anon;
grant execute on function public.remove_member(uuid, uuid), public.transfer_ownership(uuid, uuid, text),
  public.leave_company(uuid), public.delete_company(uuid, text), public.delete_my_account() to authenticated;

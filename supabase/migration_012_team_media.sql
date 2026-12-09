-- RigLog migration 012: photos and videos are visible only to the team they belong to.
-- File path: <company id>/<team id or _none>/<file>. People see a team's files if they are in
-- that team, or if their role can see every team (Owner, Admin, Rig Manager, Company Man).
-- Files on equipment with no team (_none) are visible to the whole company. Run once in the SQL Editor.

create or replace function public.can_see_team_files(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members m
    where m.company_id = public.path_company(p) and m.user_id = auth.uid()
      and (split_part(p, '/', 2) = '_none' or m.team = split_part(p, '/', 2)
           or m.role in ('Owner','Admin','Rig Manager','Company Man'))
  );
$$;
revoke all on function public.can_see_team_files(text) from public, anon;
grant execute on function public.can_see_team_files(text) to authenticated;

drop policy if exists media_read on storage.objects;
create policy media_read on storage.objects for select to authenticated
  using (bucket_id = 'media' and public.can_see_team_files(name));
drop policy if exists media_add on storage.objects;
create policy media_add on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.can_see_team_files(name));
drop policy if exists media_replace on storage.objects;
create policy media_replace on storage.objects for update to authenticated
  using (bucket_id = 'media' and owner_id = auth.uid()::text and public.can_see_team_files(name))
  with check (bucket_id = 'media' and public.can_see_team_files(name));

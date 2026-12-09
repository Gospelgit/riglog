-- RigLog migration 011: photos, videos and comments.
-- Files go into a private storage bucket, one folder per company (folder name = company id).
-- Only members of that company can see or add files in its folder; the person who added a
-- file, an Admin or the Owner can remove it. Limits: 50 MB per file, photos and videos only.
-- Run once in the SQL Editor.

alter table public.records drop constraint if exists records_kind_check;
alter table public.records add constraint records_kind_check
  check (kind in ('equipment','plans','records','workorders','ptws','templates','departments','crew','certificates','reports','hazards','sites','media','comments'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 52428800,
        array['image/jpeg','image/png','image/webp','image/heic','video/mp4','video/quicktime','video/webm','video/3gpp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- The company that a file path belongs to (first folder), or null for anything else.
create or replace function public.path_company(p text) returns uuid
language plpgsql immutable as $$
begin
  return split_part(p, '/', 1)::uuid;
exception when others then
  return null;
end $$;

drop policy if exists media_read on storage.objects;
create policy media_read on storage.objects for select to authenticated
  using (bucket_id = 'media' and public.is_member(public.path_company(name)));
drop policy if exists media_add on storage.objects;
create policy media_add on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_member(public.path_company(name)));
drop policy if exists media_replace on storage.objects;
create policy media_replace on storage.objects for update to authenticated
  using (bucket_id = 'media' and owner_id = auth.uid()::text and public.is_member(public.path_company(name)))
  with check (bucket_id = 'media' and public.is_member(public.path_company(name)));
drop policy if exists media_remove on storage.objects;
create policy media_remove on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (owner_id = auth.uid()::text or public.is_admin(public.path_company(name))));

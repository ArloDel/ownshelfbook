-- Cover images, one file per image under the owner's folder: <user id>/<sha-256 of the data URL>.
-- Private: only the owner reads, lists and uploads them. Files never change, so no update policy.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('covers', 'covers', false, 262144, array['image/*']);

create policy "read own covers" on storage.objects for select
  to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "add own covers" on storage.objects for insert
  to authenticated
  with check (bucket_id = 'covers' and (storage.foldername(name))[1] = (select auth.uid())::text);

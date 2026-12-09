-- One row per user: the whole library, in the same shape as a backup file.
create table public.library (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.library enable row level security;

grant select, insert, update on public.library to authenticated;

create policy "read own library" on public.library for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "add own library" on public.library for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "change own library" on public.library for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

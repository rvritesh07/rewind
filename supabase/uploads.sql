-- Student and admin uploads: papers are read and filed automatically; unsure ones wait in the Inbox.
alter table public.crawl_items alter column source_id drop not null;
alter table public.crawl_items add column if not exists uploaded_by uuid references auth.users on delete set null;
alter table public.papers add column if not exists uploaded_by uuid references auth.users on delete set null;
create index if not exists papers_uploaded_by on public.papers (uploaded_by, created_at);
create index if not exists crawl_items_uploaded_by on public.crawl_items (uploaded_by, created_at);

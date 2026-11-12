-- ============================================================
-- Rewind — database (v2, fully data-driven)
-- Paste into Supabase → SQL Editor → Run, on a fresh project.
-- Nothing about boards, universities, courses or subjects lives in the app code:
-- it is all rows in these tables, managed from /admin.
-- ============================================================
create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ---------- Admins ----------
create table if not exists public.admins (user_id uuid primary key references auth.users on delete cascade);
alter table public.admins enable row level security;
drop policy if exists "admins read self" on public.admins;
create policy "admins read self" on public.admins for select using (user_id = auth.uid());

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------- Taxonomy ----------
-- Top-level groups shown as tabs (e.g. School Boards, Entrance Exams, University, Govt Jobs).
create table if not exists public.categories (
  id        text primary key check (id ~ '^[a-z0-9-]+$'),
  name      text not null,
  name_hi   text,
  sort      int  not null default 0,
  active    boolean not null default true
);

-- Who conducts the exam: a board (CBSE), a university (IGNOU), an exam agency (NTA for JEE/NEET) or a recruiter (UPSC).
-- For entrance/govt exams we store the exam itself as the body (e.g. "JEE Main"), with the agency in `conducted_by`.
create table if not exists public.bodies (
  id           uuid primary key default gen_random_uuid(),
  category_id  text not null references public.categories on update cascade,
  kind         text not null default 'board' check (kind in ('board','university','exam','recruiter','other')),
  name         text not null,                 -- "Central Board of Secondary Education"
  short_name   text,                          -- "CBSE"
  name_hi      text,
  conducted_by text,                          -- "NTA" for JEE Main
  state        text,
  district     text,
  aishe_code   text unique,                   -- from the AISHE directory, for universities
  university_type text,                       -- Central / State Public / State Private / Deemed / INI
  established  int,
  website      text,
  source       text,                          -- where this row came from (e.g. "AISHE 2024-25", "admin")
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (category_id, name)
);
create index if not exists bodies_name_trgm on public.bodies using gin (lower(name || ' ' || coalesce(short_name,'')) gin_trgm_ops);

-- What is studied/examined under a body: "Class 12", "BCA", "B.E./B.Tech (Paper 1)", "Prelims".
create table if not exists public.programs (
  id        uuid primary key default gen_random_uuid(),
  body_id   uuid not null references public.bodies on delete cascade,
  name      text not null,
  name_hi   text,
  level     text check (level in ('school','diploma','ug','pg','phd','entrance','recruitment','other')),
  sort      int not null default 0,
  active    boolean not null default true,
  unique (body_id, name)
);

-- Subjects / papers offered in a program: "Physics", "MCS-021 Data Structures".
create table if not exists public.subjects (
  id         uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs on delete cascade,
  name       text not null,
  code       text,
  name_hi    text,
  sort       int not null default 0,
  active     boolean not null default true,
  unique (program_id, name)
);

-- Notes for years with no exam (e.g. COVID-19 cancellations), shown in results.
create table if not exists public.exam_notes (
  id      uuid primary key default gen_random_uuid(),
  body_id uuid not null references public.bodies on delete cascade,
  year    int  not null,
  note    text not null,
  note_hi text,
  unique (body_id, year)
);

-- ---------- Papers ----------
create table if not exists public.papers (
  id            uuid primary key default gen_random_uuid(),
  subject_id    uuid not null references public.subjects on delete restrict,
  year          int  not null check (year between 1990 and 2100),
  variant       text not null default 'Main exam',   -- Session 1, Term 2, June TEE, Shift 1…
  language      text not null default 'English',
  memory_based  boolean not null default false,
  has_solutions boolean not null default false,
  file_path     text not null unique,
  file_size     bigint,
  downloads     int  not null default 0,
  published     boolean not null default true,
  created_at    timestamptz not null default now(),
  unique (subject_id, year, variant, language)
);
create index if not exists papers_subject_year on public.papers (subject_id, year desc);
create index if not exists papers_created on public.papers (created_at desc);

-- ---------- Row level security ----------
do $$ declare t text; begin
  foreach t in array array['categories','bodies','programs','subjects','exam_notes','papers'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "public read" on public.%I', t);
    execute format('drop policy if exists "admin write" on public.%I', t);
    execute format('create policy "admin write" on public.%I for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;
create policy "public read" on public.categories for select using (active or public.is_admin());
create policy "public read" on public.bodies     for select using (active or public.is_admin());
create policy "public read" on public.programs   for select using (active or public.is_admin());
create policy "public read" on public.subjects   for select using (active or public.is_admin());
create policy "public read" on public.exam_notes for select using (true);
create policy "public read" on public.papers     for select using (published or public.is_admin());

-- ---------- Flat catalog (everything the site reads) ----------
create or replace view public.paper_catalog with (security_invoker = on) as
select p.id, p.year, p.variant, p.language, p.memory_based, p.has_solutions, p.file_path, p.file_size, p.downloads, p.published, p.created_at,
       c.id as category_id, c.name as category, c.name_hi as category_hi,
       b.id as body_id, b.name as body, coalesce(b.short_name, b.name) as body_short, b.name_hi as body_hi, b.kind as body_kind,
       g.id as program_id, g.name as program, g.name_hi as program_hi,
       s.id as subject_id, s.name as subject, s.code as subject_code, s.name_hi as subject_hi,
       lower(concat_ws(' ', c.name, b.name, b.short_name, b.conducted_by, g.name, s.name, s.code, p.year::text, p.variant, p.language)) as search
from public.papers p
join public.subjects s on s.id = p.subject_id and s.active
join public.programs g on g.id = s.program_id and g.active
join public.bodies b on b.id = g.body_id and b.active
join public.categories c on c.id = b.category_id and c.active;

-- ---------- Read API (RPC) used by the website ----------
-- Dropdown options: only combinations that actually have published papers.
create or replace function public.catalog_facets()
returns table (category_id text, body_id uuid, body text, body_short text, body_hi text, program_id uuid, program text, program_hi text,
               subject_id uuid, subject text, subject_hi text, year int, n int)
language sql stable set search_path = public as $$
  select category_id, body_id, body, body_short, body_hi, program_id, program, program_hi, subject_id, subject, subject_hi, year, count(*)::int
  from paper_catalog where published
  group by 1,2,3,4,5,6,7,8,9,10,11,12;
$$;

create or replace function public.search_papers(
  p_category text default null, p_body uuid default null, p_program uuid default null, p_subject uuid default null,
  p_year int default null, p_q text default null, p_limit int default 24, p_offset int default 0)
returns setof public.paper_catalog
language plpgsql stable set search_path = public as $$
declare tok text; sql text := 'select * from paper_catalog where published';
begin
  if p_category is not null then sql := sql || format(' and category_id = %L', p_category); end if;
  if p_body     is not null then sql := sql || format(' and body_id = %L', p_body); end if;
  if p_program  is not null then sql := sql || format(' and program_id = %L', p_program); end if;
  if p_subject  is not null then sql := sql || format(' and subject_id = %L', p_subject); end if;
  if p_year     is not null then sql := sql || format(' and year = %s', p_year); end if;
  if p_q is not null and length(trim(p_q)) > 0 then
    foreach tok in array regexp_split_to_array(lower(trim(p_q)), '\s+') loop
      if length(tok) > 0 then sql := sql || format(' and search like %L', '%' || replace(replace(tok,'%',''),'_','') || '%'); end if;
    end loop;
  end if;
  sql := sql || format(' order by year desc, body_short, program, subject, variant limit %s offset %s', least(greatest(p_limit,1),100), greatest(p_offset,0));
  return query execute sql;
end $$;

create or replace function public.get_paper(p_id uuid)
returns setof public.paper_catalog language sql stable set search_path = public as $$
  select * from paper_catalog where id = p_id and published;
$$;

create or replace function public.related_papers(p_id uuid, p_limit int default 12)
returns setof public.paper_catalog language sql stable set search_path = public as $$
  select c.* from paper_catalog c join paper_catalog me on me.id = p_id
  where c.subject_id = me.subject_id and c.id <> p_id and c.published
  order by c.year desc, c.variant limit p_limit;
$$;

create or replace function public.recent_papers(p_limit int default 8)
returns setof public.paper_catalog language sql stable set search_path = public as $$
  select * from paper_catalog where published order by created_at desc limit p_limit;
$$;

create or replace function public.papers_by_ids(p_ids uuid[])
returns setof public.paper_catalog language sql stable set search_path = public as $$
  select * from paper_catalog where published and id = any(p_ids) order by year desc;
$$;

create or replace function public.body_notes(p_body uuid)
returns setof public.exam_notes language sql stable set search_path = public as $$
  select * from exam_notes where body_id = p_body order by year desc;
$$;

grant execute on function public.catalog_facets(), public.search_papers(text,uuid,uuid,uuid,int,text,int,int), public.get_paper(uuid),
  public.related_papers(uuid,int), public.recent_papers(int), public.papers_by_ids(uuid[]), public.body_notes(uuid) to anon, authenticated;

-- Download counter
create or replace function public.increment_download(pid uuid) returns void
language sql security definer set search_path = public as $$
  update public.papers set downloads = downloads + 1 where id = pid and published;
$$;
grant execute on function public.increment_download(uuid) to anon, authenticated;

-- ---------- Storage for PDFs (public read, admin write, 50 MB, PDF only) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('papers', 'papers', true, 52428800, array['application/pdf'])
on conflict (id) do nothing;
drop policy if exists "papers admin insert" on storage.objects;
drop policy if exists "papers admin update" on storage.objects;
drop policy if exists "papers admin delete" on storage.objects;
create policy "papers admin insert" on storage.objects for insert to authenticated with check (bucket_id = 'papers' and public.is_admin());
create policy "papers admin update" on storage.objects for update to authenticated using (bucket_id = 'papers' and public.is_admin());
create policy "papers admin delete" on storage.objects for delete to authenticated using (bucket_id = 'papers' and public.is_admin());

-- ---------- Auto-fetch (crawler) ----------
-- Where papers come from. Only add official sources (boards, NTA, UPSC, IITs…).
create table if not exists public.crawl_sources (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  url                text not null unique,                 -- listing page to read
  body_id            uuid not null references public.bodies on delete cascade,
  default_program_id uuid references public.programs on delete set null,
  link_pattern       text not null default '\.(pdf|zip)(\?.*)?$',   -- which links are papers
  follow_pattern     text,                                  -- optional: sub-pages to also read (e.g. ?page=)
  exclude_pattern    text default '(answer[ _-]?key|/keys?/|marking[ _-]?scheme|syllabus|notice)',  -- links to ignore
  max_pages          int  not null default 1 check (max_pages between 1 and 50),
  program_rules      jsonb not null default '[]',           -- [{"match":"/XII/","program_id":"…"}]
  variant_rules      jsonb not null default '[]',           -- [{"match":"COMPTT","variant":"Compartment"}]
  default_variant    text not null default 'Main exam',
  default_language   text not null default 'English',
  auto_publish       boolean not null default true,         -- confident matches go live without review
  auto_create_subjects boolean not null default true,       -- create a subject when its name is clear
  min_year           int,                                   -- ignore papers older than this
  enabled            boolean not null default true,
  last_run_at        timestamptz,
  last_status        text,
  created_at         timestamptz not null default now()
);

-- Every file link the crawler has seen, so nothing is downloaded twice.
create table if not exists public.crawl_items (
  id          uuid primary key default gen_random_uuid(),
  source_id   uuid not null references public.crawl_sources on delete cascade,
  url         text not null,
  entry       text not null default '',                     -- file name inside a ZIP ('' for direct PDFs)
  link_text   text, row_text text, heading text,
  status      text not null default 'new' check (status in ('new','published','review','skipped','error','rejected')),
  reason      text,
  suggested   jsonb not null default '{}',                  -- {program_id, subject_id, subject_name, year, variant}
  file_path   text, file_size bigint,
  paper_id    uuid references public.papers on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (url, entry)
);
create index if not exists crawl_items_status on public.crawl_items (status, created_at);

alter table public.papers add column if not exists source_url text;
alter table public.papers add column if not exists source_id uuid references public.crawl_sources on delete set null;

-- Pages where a link is only an icon: where the paper's name and exam sit (CSS), which papers to take, how to name subjects,
-- and an optional site reader for form-based pages (adapter = 'jpsc'; adapter_state keeps its place between runs).
alter table public.crawl_sources
  add column if not exists row_selector text,
  add column if not exists label_selector text,
  add column if not exists heading_selector text,
  add column if not exists include_pattern text,
  add column if not exists subject_rules jsonb not null default '[]',
  add column if not exists adapter text,
  add column if not exists adapter_state jsonb;

alter table public.crawl_sources enable row level security;
alter table public.crawl_items   enable row level security;
drop policy if exists "admin all" on public.crawl_sources;
drop policy if exists "admin all" on public.crawl_items;
create policy "admin all" on public.crawl_sources for all using (public.is_admin()) with check (public.is_admin());
create policy "admin all" on public.crawl_items   for all using (public.is_admin()) with check (public.is_admin());

-- ---------- Saved papers (only for students who choose to sign in) ----------
create table if not exists public.saved_papers (
  user_id    uuid not null references auth.users on delete cascade,
  paper_id   uuid not null references public.papers on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, paper_id)
);
alter table public.saved_papers enable row level security;
drop policy if exists "own saves" on public.saved_papers;
create policy "own saves" on public.saved_papers for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Merge device saves into the signed-in account (ignores ids that no longer exist) and return the account's list.
create or replace function public.merge_saved(p_ids uuid[] default '{}') returns setof uuid
language plpgsql security invoker set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.saved_papers (user_id, paper_id)
    select auth.uid(), p.id from public.papers p where p.id = any(coalesce(p_ids, '{}')) and p.published
    on conflict do nothing;
  return query select s.paper_id from public.saved_papers s join public.papers p on p.id = s.paper_id
    where s.user_id = auth.uid() and p.published order by s.created_at desc;
end $$;
grant execute on function public.merge_saved(uuid[]) to authenticated;

-- Explicit table grants (Supabase usually adds these itself; row-level security above still decides what each user can touch).
grant usage on schema public to anon, authenticated;
grant select on public.categories, public.bodies, public.programs, public.subjects, public.exam_notes, public.papers, public.paper_catalog to anon, authenticated;
grant insert, update, delete on public.categories, public.bodies, public.programs, public.subjects, public.exam_notes, public.papers to authenticated;
grant select, insert, update, delete on public.crawl_sources, public.crawl_items, public.saved_papers to authenticated;
grant select on public.admins to authenticated;

-- ============================================================
-- After creating your login in Authentication → Users:
--   insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
-- Then open /admin to add categories, boards, courses and subjects (or import them),
-- and add official sources under Admin → Sources so papers are fetched automatically.
-- ============================================================
-- Rebuilt ("retyped") papers: a paper can now be either a PDF file or structured content.
alter table public.papers alter column file_path drop not null;
alter table public.papers add column if not exists content jsonb;
alter table public.papers add column if not exists origin text not null default 'official';
alter table public.papers add column if not exists verified boolean not null default true;
alter table public.papers drop constraint if exists papers_file_or_content;
alter table public.papers add constraint papers_file_or_content check (file_path is not null or content is not null);
alter table public.papers drop constraint if exists papers_origin_check;
alter table public.papers add constraint papers_origin_check check (origin in ('official','third_party','upload'));

-- Sources: 'file' keeps the PDF (official sites); 'rebuild' retypes the questions and never stores the file (third-party sites).
alter table public.crawl_sources add column if not exists mode text not null default 'file';
alter table public.crawl_sources drop constraint if exists crawl_sources_mode_check;
alter table public.crawl_sources add constraint crawl_sources_mode_check check (mode in ('file','rebuild'));
alter table public.crawl_items add column if not exists content jsonb;

-- The catalogue view gets three small columns (content itself is fetched only on the paper page).
create or replace view public.paper_catalog with (security_invoker = on) as
select p.id, p.year, p.variant, p.language, p.memory_based, p.has_solutions, p.file_path, p.file_size, p.downloads, p.published, p.created_at,
       c.id as category_id, c.name as category, c.name_hi as category_hi,
       b.id as body_id, b.name as body, coalesce(b.short_name, b.name) as body_short, b.name_hi as body_hi, b.kind as body_kind,
       g.id as program_id, g.name as program, g.name_hi as program_hi,
       s.id as subject_id, s.name as subject, s.code as subject_code, s.name_hi as subject_hi,
       lower(concat_ws(' ', c.name, b.name, b.short_name, b.conducted_by, g.name, s.name, s.code, p.year::text, p.variant, p.language)) as search,
       (p.content is not null) as has_content, p.origin, p.verified
from public.papers p
join public.subjects s on s.id = p.subject_id and s.active
join public.programs g on g.id = s.program_id and g.active
join public.bodies b on b.id = g.body_id and b.active
join public.categories c on c.id = b.category_id and c.active;

create or replace function public.get_paper_content(p_id uuid) returns jsonb
language sql stable set search_path = public as $$
  select content from papers where id = p_id and published;
$$;
grant execute on function public.get_paper_content(uuid) to anon, authenticated;
grant select on public.paper_catalog to anon, authenticated;
alter table public.crawl_sources alter column exclude_pattern set default '(answer[ _-]?key|_keys?([/._-]|$)|/keys?/|marking[ _-]?scheme|syllabus|notice|brochure|poster|advertisement|newspaper|report|sample|mock|model[ _-]?paper|expected)';
-- Student and admin uploads: papers are read and filed automatically; unsure ones wait in the Inbox.
alter table public.crawl_items alter column source_id drop not null;
alter table public.crawl_items add column if not exists uploaded_by uuid references auth.users on delete set null;
alter table public.papers add column if not exists uploaded_by uuid references auth.users on delete set null;
create index if not exists papers_uploaded_by on public.papers (uploaded_by, created_at);
create index if not exists crawl_items_uploaded_by on public.crawl_items (uploaded_by, created_at);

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

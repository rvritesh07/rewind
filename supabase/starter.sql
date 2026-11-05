-- Optional starter data: three official sources the auto-fetcher can crawl straight away.
-- Run AFTER schema.sql. Safe to re-run: existing rows are kept and nothing is duplicated.
-- Then open /admin → Auto-fetch → "Run all" (or wait for the nightly run).

insert into public.categories (id, name, name_hi, sort) values
  ('school-boards', 'School Boards', 'स्कूल बोर्ड', 1),
  ('entrance', 'Entrance Exams', 'प्रवेश परीक्षा', 2),
  ('govt-jobs', 'Govt Jobs', 'सरकारी नौकरी', 4)
on conflict (id) do nothing;

insert into public.bodies (category_id, kind, name, short_name, name_hi, conducted_by, website, source) values
  ('school-boards', 'board', 'Central Board of Secondary Education', 'CBSE', 'केंद्रीय माध्यमिक शिक्षा बोर्ड', 'Ministry of Education', 'https://www.cbse.gov.in', 'starter'),
  ('entrance', 'exam', 'Graduate Aptitude Test in Engineering', 'GATE', 'गेट', 'IITs and IISc', 'https://gate2026.iitg.ac.in', 'starter'),
  ('govt-jobs', 'recruiter', 'Union Public Service Commission', 'UPSC', 'संघ लोक सेवा आयोग', 'Government of India', 'https://www.upsc.gov.in', 'starter')
on conflict (category_id, name) do nothing;

insert into public.programs (body_id, name, name_hi, level, sort)
select b.id, p.name, p.name_hi, p.level, p.sort
from (values
  ('CBSE', 'Class 12', 'कक्षा 12', 'school', 1),
  ('CBSE', 'Class 10', 'कक्षा 10', 'school', 2),
  ('GATE', 'GATE', 'गेट', 'entrance', 1),
  ('UPSC', 'Civil Services (Preliminary)', 'सिविल सेवा (प्रारंभिक)', 'recruitment', 1),
  ('UPSC', 'Civil Services (Main)', 'सिविल सेवा (मुख्य)', 'recruitment', 2),
  ('UPSC', 'Engineering Services', 'इंजीनियरिंग सेवा', 'recruitment', 3),
  ('UPSC', 'Combined Defence Services', 'संयुक्त रक्षा सेवा', 'recruitment', 4),
  ('UPSC', 'National Defence Academy', 'राष्ट्रीय रक्षा अकादमी', 'recruitment', 5)
) as p(body, name, name_hi, level, sort)
join public.bodies b on b.short_name = p.body and b.source = 'starter'
on conflict (body_id, name) do nothing;

-- CBSE: one page, tables of SUBJECT → Download (.zip/.pdf). Class comes from /XII/ or /X/ in the URL.
insert into public.crawl_sources (name, url, body_id, link_pattern, program_rules, variant_rules, default_variant, min_year)
select 'CBSE question papers', 'https://www.cbse.gov.in/cbsenew/question-paper.html', b.id,
  '\.(pdf|zip)(\?.*)?$',
  jsonb_build_array(
    jsonb_build_object('match', '/XII/', 'program_id', (select id from public.programs where body_id = b.id and name = 'Class 12')),
    jsonb_build_object('match', '/X/',   'program_id', (select id from public.programs where body_id = b.id and name = 'Class 10'))),
  jsonb_build_array(jsonb_build_object('match', 'comptt|compartment|supplementary', 'variant', 'Compartment')),
  'Main exam', extract(year from now())::int - 10
from public.bodies b where b.short_name = 'CBSE' and b.source = 'starter'
on conflict (url) do nothing;

-- GATE: download page, PDFs named <PAPER><YEAR>.pdf with the discipline as link text.
insert into public.crawl_sources (name, url, body_id, default_program_id, default_variant, min_year)
select 'GATE question papers', 'https://gate2026.iitg.ac.in/download.html', b.id,
  (select id from public.programs where body_id = b.id and name = 'GATE'), 'Main exam', extract(year from now())::int - 10
from public.bodies b where b.short_name = 'GATE' and b.source = 'starter'
on conflict (url) do nothing;

-- UPSC: one page grouped by exam and year. The exam is matched from the section heading against
-- the program names above; anything that doesn't match lands in the Inbox for you to file.
insert into public.crawl_sources (name, url, body_id, default_variant, min_year)
select 'UPSC previous papers', 'https://www.upsc.gov.in/examinations/previous-question-papers', b.id, 'Main exam', extract(year from now())::int - 10
from public.bodies b where b.short_name = 'UPSC' and b.source = 'starter'
on conflict (url) do nothing;

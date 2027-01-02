-- Rewind on Cloudflare D1 (SQLite). Same tables, columns and keys as the old Postgres database it was copied from, so every row
-- copies across unchanged: uuids and timestamps are text (ISO 8601), true/false are 1/0, JSON is text.
PRAGMA foreign_keys = OFF;
CREATE TABLE IF NOT EXISTS categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, name_hi TEXT, sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS bodies (id TEXT PRIMARY KEY, category_id TEXT NOT NULL REFERENCES categories(id), kind TEXT NOT NULL DEFAULT 'board', name TEXT NOT NULL, short_name TEXT, name_hi TEXT,
  conducted_by TEXT, state TEXT, district TEXT, aishe_code TEXT, university_type TEXT, established INTEGER, website TEXT, source TEXT, active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), UNIQUE (category_id, name));
CREATE TABLE IF NOT EXISTS programs (id TEXT PRIMARY KEY, body_id TEXT NOT NULL REFERENCES bodies(id) ON DELETE CASCADE, name TEXT NOT NULL, name_hi TEXT, level TEXT, sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, UNIQUE (body_id, name));
CREATE TABLE IF NOT EXISTS subjects (id TEXT PRIMARY KEY, program_id TEXT NOT NULL REFERENCES programs(id) ON DELETE CASCADE, name TEXT NOT NULL, code TEXT, name_hi TEXT, sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, UNIQUE (program_id, name));
CREATE TABLE IF NOT EXISTS papers (id TEXT PRIMARY KEY, subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE, year INTEGER NOT NULL, variant TEXT NOT NULL DEFAULT 'Main exam', language TEXT NOT NULL DEFAULT 'English',
  memory_based INTEGER NOT NULL DEFAULT 0, has_solutions INTEGER NOT NULL DEFAULT 0, file_path TEXT, file_size INTEGER, downloads INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), source_url TEXT, source_id TEXT, content TEXT, origin TEXT NOT NULL DEFAULT 'official', verified INTEGER NOT NULL DEFAULT 1,
  uploaded_by TEXT, compressed_at TEXT, UNIQUE (subject_id, year, variant, language));
CREATE TABLE IF NOT EXISTS exam_notes (id TEXT PRIMARY KEY, body_id TEXT NOT NULL REFERENCES bodies(id) ON DELETE CASCADE, year INTEGER NOT NULL, note TEXT NOT NULL, note_hi TEXT, UNIQUE (body_id, year));
CREATE TABLE IF NOT EXISTS crawl_sources (id TEXT PRIMARY KEY, name TEXT NOT NULL, url TEXT NOT NULL, body_id TEXT NOT NULL, default_program_id TEXT, link_pattern TEXT NOT NULL, follow_pattern TEXT, exclude_pattern TEXT,
  max_pages INTEGER NOT NULL DEFAULT 1, program_rules TEXT NOT NULL DEFAULT '[]', variant_rules TEXT NOT NULL DEFAULT '[]', default_variant TEXT NOT NULL DEFAULT 'Main exam', default_language TEXT NOT NULL DEFAULT 'English',
  auto_publish INTEGER NOT NULL DEFAULT 1, auto_create_subjects INTEGER NOT NULL DEFAULT 1, min_year INTEGER, enabled INTEGER NOT NULL DEFAULT 1, last_run_at TEXT, last_status TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), mode TEXT NOT NULL DEFAULT 'file', ignore_robots INTEGER NOT NULL DEFAULT 0, permission_note TEXT, rewrite_from TEXT, rewrite_to TEXT,
  row_selector TEXT, label_selector TEXT, heading_selector TEXT, include_pattern TEXT, subject_rules TEXT NOT NULL DEFAULT '[]', adapter TEXT, adapter_state TEXT);
CREATE TABLE IF NOT EXISTS crawl_items (id TEXT PRIMARY KEY, source_id TEXT, url TEXT NOT NULL, entry TEXT NOT NULL DEFAULT '', link_text TEXT, row_text TEXT, heading TEXT, status TEXT NOT NULL DEFAULT 'new', reason TEXT,
  suggested TEXT NOT NULL DEFAULT '{}', file_path TEXT, file_size INTEGER, paper_id TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), content TEXT, uploaded_by TEXT);
CREATE TABLE IF NOT EXISTS paper_requests (id TEXT PRIMARY KEY, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), user_id TEXT, body TEXT NOT NULL, course TEXT, semester TEXT, subject TEXT NOT NULL,
  year TEXT, note TEXT, status TEXT NOT NULL DEFAULT 'open', paper_id TEXT, reason TEXT, hidden INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS saved_papers (user_id TEXT NOT NULL, paper_id TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), PRIMARY KEY (user_id, paper_id));
CREATE TABLE IF NOT EXISTS admins (user_id TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS search_log (id INTEGER PRIMARY KEY, q TEXT NOT NULL, results INTEGER NOT NULL, lang TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE IF NOT EXISTS rate_hits (key TEXT NOT NULL, bucket TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (key, bucket));
-- lookups the site does all the time
CREATE INDEX IF NOT EXISTS bodies_cat ON bodies(category_id);
CREATE INDEX IF NOT EXISTS programs_body ON programs(body_id);
CREATE INDEX IF NOT EXISTS subjects_program ON subjects(program_id);
CREATE INDEX IF NOT EXISTS papers_subject ON papers(subject_id, year);
CREATE INDEX IF NOT EXISTS papers_created ON papers(created_at);
-- opening a paper's PDF (/api/file) looks it up by file_path: papers_file_path_key (UNIQUE, made with the table) covers that
-- a student's own uploads (My uploads, the hourly limit, "where you last uploaded"); papers_uploads covers published ones only
CREATE INDEX IF NOT EXISTS papers_uploader ON papers(uploaded_by, created_at);
CREATE INDEX IF NOT EXISTS crawl_items_uploader ON crawl_items(uploaded_by, created_at);
-- the crawler takes a source's next links in id order ("after the last one I took", lib/crawler/run.ts): with id in the
-- index the database seeks straight to that point instead of reading the source's whole queue to sort it
CREATE INDEX IF NOT EXISTS crawl_items_pick ON crawl_items(source_id, status, id);
CREATE INDEX IF NOT EXISTS requests_status ON paper_requests(status, created_at);
CREATE INDEX IF NOT EXISTS requests_user ON paper_requests(user_id, created_at);
CREATE INDEX IF NOT EXISTS search_log_time ON search_log(created_at);

-- The "paper catalog" the site reads: every paper with its subject, course, board and category,
-- only where all of them are switched on, plus one lowercase "search" text to match against.
DROP VIEW IF EXISTS paper_catalog;
CREATE VIEW paper_catalog AS SELECT p.id, p.year, p.variant, p.language, p.memory_based, p.has_solutions, p.file_path, p.file_size, p.downloads, p.published, p.created_at,
  c.id AS category_id, c.name AS category, c.name_hi AS category_hi, b.id AS body_id, b.name AS body, COALESCE(b.short_name, b.name) AS body_short, b.name_hi AS body_hi, b.kind AS body_kind,
  g.id AS program_id, g.name AS program, g.name_hi AS program_hi, s.id AS subject_id, s.name AS subject, s.code AS subject_code, s.name_hi AS subject_hi,
  lower(c.name || ' ' || b.name || COALESCE(' ' || b.short_name, '') || COALESCE(' ' || b.conducted_by, '') || ' ' || g.name || ' ' || s.name || COALESCE(' ' || s.code, '') || ' ' || p.year || ' ' || p.variant || ' ' || p.language) AS search,
  (p.content IS NOT NULL) AS has_content, p.origin, p.verified
FROM papers p JOIN subjects s ON s.id = p.subject_id AND s.active JOIN programs g ON g.id = s.program_id AND g.active JOIN bodies b ON b.id = g.body_id AND b.active JOIN categories c ON c.id = b.category_id AND c.active;
-- fast "contains" search over that text (3+ letters), so a search doesn't read every paper
CREATE VIRTUAL TABLE IF NOT EXISTS paper_fts USING fts5(id UNINDEXED, search, tokenize = 'trigram');
-- papers typed out by the text readers (scripts/read-papers.ts): the best reading so far, kept even when it isn't good
-- enough to show, so a paper is tried once and the question search can still use the text later
CREATE TABLE IF NOT EXISTS paper_text (id TEXT PRIMARY KEY, engine TEXT NOT NULL, pages INTEGER, chars INTEGER, questions INTEGER, score INTEGER,
  text TEXT, error TEXT, at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));

-- The site's "has the catalog changed?" check: one number, moved by these triggers whenever a published paper or a
-- board, class, subject or category changes. Checking it costs 1 read (the old check counted every paper, ~12k reads),
-- so the site can look every few minutes and show new papers within ~5 minutes. Downloads and pending uploads don't move it.
CREATE TABLE IF NOT EXISTS catalog_version (id INTEGER PRIMARY KEY CHECK (id = 1), v INTEGER NOT NULL DEFAULT 0);
INSERT OR IGNORE INTO catalog_version (id, v) VALUES (1, 0);
CREATE TRIGGER IF NOT EXISTS cv_paper_add AFTER INSERT ON papers WHEN NEW.published BEGIN UPDATE catalog_version SET v = v + 1 WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS cv_paper_del AFTER DELETE ON papers WHEN OLD.published BEGIN UPDATE catalog_version SET v = v + 1 WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS cv_paper_edit AFTER UPDATE OF published, subject_id, year, variant, language, memory_based, file_path, content ON papers
  WHEN NEW.published OR OLD.published BEGIN UPDATE catalog_version SET v = v + 1 WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS cv_subject_add AFTER INSERT ON subjects BEGIN UPDATE catalog_version SET v = v + 1 WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS cv_subject_edit AFTER UPDATE ON subjects BEGIN UPDATE catalog_version SET v = v + 1 WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS cv_subject_del AFTER DELETE ON subjects BEGIN UPDATE catalog_version SET v = v + 1 WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS cv_program_add AFTER INSERT ON programs BEGIN UPDATE catalog_version SET v = v + 1 WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS cv_program_edit AFTER UPDATE ON programs BEGIN UPDATE catalog_version SET v = v + 1 WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS cv_program_del AFTER DELETE ON programs BEGIN UPDATE catalog_version SET v = v + 1 WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS cv_body_add AFTER INSERT ON bodies BEGIN UPDATE catalog_version SET v = v + 1 WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS cv_body_edit AFTER UPDATE ON bodies BEGIN UPDATE catalog_version SET v = v + 1 WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS cv_body_del AFTER DELETE ON bodies BEGIN UPDATE catalog_version SET v = v + 1 WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS cv_cat_edit AFTER UPDATE ON categories BEGIN UPDATE catalog_version SET v = v + 1 WHERE id = 1; END;

-- Duplicates (scripts/dupes.ts, lib/dupes): a copy merged into another is unpublished and its address forwards to the
-- paper kept (the paper page looks here when a paper isn't found or isn't published)
CREATE TABLE IF NOT EXISTS paper_merges (from_id TEXT PRIMARY KEY, to_id TEXT NOT NULL, score REAL, how TEXT, at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
-- pairs that are probably one paper, for an admin to decide (Admin → Duplicates): a = the copy that would stay
CREATE TABLE IF NOT EXISTS paper_dupes (a TEXT NOT NULL, b TEXT NOT NULL, score REAL NOT NULL, how TEXT, status TEXT NOT NULL DEFAULT 'open', at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), PRIMARY KEY (a, b));
CREATE INDEX IF NOT EXISTS paper_dupes_open ON paper_dupes(status);
CREATE TABLE IF NOT EXISTS user_bans (user_id TEXT PRIMARY KEY, until TEXT NOT NULL, reason TEXT, by_id TEXT, at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));

-- Rewind's blog (lib/blog, Admin → Blog). status: on (live once publish_at has passed), draft, gone (deleted, can come back)
CREATE TABLE IF NOT EXISTS posts (slug TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '', alt TEXT NOT NULL DEFAULT '', topic TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', author TEXT NOT NULL DEFAULT '', author_id TEXT NOT NULL DEFAULT '', seo_title TEXT NOT NULL DEFAULT '', ai INTEGER NOT NULL DEFAULT 1, talk INTEGER NOT NULL DEFAULT 1, ready INTEGER NOT NULL DEFAULT 0, publish_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
-- post_work: changes to an article that is out, until they're put out too. post_versions: earlier versions. post_stats: views, reads (30 seconds), shares, claps by day and for ever ('all')
CREATE TABLE IF NOT EXISTS post_work (slug TEXT PRIMARY KEY, data TEXT NOT NULL, by TEXT NOT NULL, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS post_versions (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL, at TEXT NOT NULL, by TEXT NOT NULL DEFAULT '', title TEXT NOT NULL, description TEXT NOT NULL, body TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS post_versions_slug ON post_versions (slug, id);
CREATE TABLE IF NOT EXISTS post_voice (slug TEXT PRIMARY KEY, path TEXT NOT NULL, secs INTEGER NOT NULL, hash TEXT NOT NULL, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS post_stats (slug TEXT NOT NULL, day TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 0, reads INTEGER NOT NULL DEFAULT 0, shares INTEGER NOT NULL DEFAULT 0, claps INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (slug, day)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS post_claps (slug TEXT NOT NULL, who TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (slug, who)) WITHOUT ROWID;
-- Comments under the articles (lib/comments). status: on, held (being checked), gone (removed, text wiped)
CREATE TABLE IF NOT EXISTS post_comments (id TEXT PRIMARY KEY, slug TEXT NOT NULL, user_id TEXT NOT NULL, parent TEXT, body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'held', at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE INDEX IF NOT EXISTS post_comments_slug ON post_comments (slug, status, at);

-- what's popular (the home page): only the few hundred downloaded papers, not all 30,000
CREATE INDEX IF NOT EXISTS papers_popular ON papers (subject_id, downloads) WHERE published AND downloads > 0;
-- exact or near copies of papers_file_path_key, crawl_items_status_at, crawl_items_pick and crawl_items_url_entry_key:
-- every save of a paper or a find was written once more for each
DROP INDEX IF EXISTS papers_file;
DROP INDEX IF EXISTS crawl_items_status;
DROP INDEX IF EXISTS crawl_items_source;
DROP INDEX IF EXISTS crawl_items_url;

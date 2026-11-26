# Working on Rewind

Write only what the task needs (the Ponytail rules, github.com/DietrichGebert/ponytail, MIT).

Before writing code, read the task and the code it touches, trace the real flow, then take the first step that works:

1. Does it need to exist? Skip features, options and flexibility nobody asked for; say in one line what was skipped.
2. Is it already in this codebase? Reuse the helper, component or pattern the way the code around it does.
3. Does the standard library do it?
4. Does the platform (browser, Next.js, Cloudflare, D1, R2) do it?
5. Does an installed dependency do it? Never add a dependency for a few lines.
6. Can it be one line a reader understands at a glance?
7. Otherwise, the minimum code that works.

Never cut: validation where data comes in, error handling that prevents data loss, security, accessibility, and
anything the user asked for. Finish every part the change needs (callers, tests). Code that is moved keeps its
checks. A bug fix: find every caller and fix the shared function once. New non-trivial logic gets one small test.

A deliberate shortcut with a known limit gets one comment: `shortcut: <the limit>, <when to upgrade>`.

Rewind specifics: D1 reads are limited (5M a day), so no query may scan a whole table on a hot path. Never put
secrets in code. Respect robots.txt and site blocks when crawling. Post real question papers only, never answers.

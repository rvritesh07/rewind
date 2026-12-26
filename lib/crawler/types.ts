// variant / subject may use "$1"… (groups of match). variant rules can also set year (0 = not known: Inbox) and language;
// subject rules with on: "url" are tested on the file's address instead of its name.
export type Rule = { match: string; program_id?: string; variant?: string; subject?: string; year?: number | string; language?: string; on?: "url" };
export type Source = {
  id: string; name: string; url: string; body_id: string; default_program_id: string | null;
  link_pattern: string; follow_pattern: string | null; exclude_pattern: string | null; max_pages: number;
  program_rules: Rule[]; variant_rules: Rule[]; default_variant: string; default_language: string;
  auto_publish: boolean; auto_create_subjects: boolean; mode?: "file" | "rebuild"; min_year: number | null; enabled: boolean; ignore_robots?: boolean; permission_note?: string | null; rewrite_from?: string | null; rewrite_to?: string | null;
  row_selector?: string | null; label_selector?: string | null; heading_selector?: string | null; include_pattern?: string | null;
  subject_rules?: Rule[]; adapter?: string | null; adapter_state?: Record<string, unknown> | null;
};
export type Link = { url: string; link_text: string; row_text: string; heading: string };
export type ProgramRow = { id: string; body_id: string; name: string };
export type SubjectRow = { id: string; program_id: string; name: string; code: string | null };
export type Suggestion = {
  program_id: string | null; program_name?: string | null; subject_id: string | null; subject_name: string | null; year: number | null; variant: string; // program_name: a course the university doesn't have yet, made when the paper is filed
  language?: string; confident: boolean; reason: string;
};

export type Paper = {
  id: string; year: number; variant: string; language: string; memory_based: boolean; has_solutions: boolean;
  file_path: string | null; file_size: number | null; downloads: number; published: boolean; created_at: string;
  category_id: string; category: string; category_hi: string | null;
  body_id: string; body: string; body_short: string; body_hi: string | null; body_kind: string;
  program_id: string; program: string; program_hi: string | null;
  subject_id: string; subject: string; subject_code: string | null; subject_hi: string | null;
  has_content?: boolean; more?: number; // more?: in a word search, how many more papers this list has beyond the ones shown
  langs?: { id: string; language: string }[]; // in a list: the same paper in every language it has (this one is the card)
  origin?: "official" | "third_party" | "upload"; verified?: boolean;
};
export type Facet = {
  category_id: string; body_id: string; body: string; body_short: string; body_hi: string | null;
  program_id: string; program: string; program_hi: string | null;
  subject_id: string; subject: string; subject_hi: string | null; year: number; variant?: string; n: number;
};
export type Category = { id: string; name: string; name_hi: string | null; sort: number; active?: boolean };
export type Note = { id: string; body_id: string; year: number; note: string; note_hi: string | null };
export type Filters = { category?: string; body?: string; program?: string; session?: string; subject?: string; year?: number; q?: string };

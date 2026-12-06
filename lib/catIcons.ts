// Line icons for the four categories (school boards, entrance exams, universities, government jobs), shared by the
// finders and the list pages.
export const CAT_KEY = (id: string, name: string) => { const x = `${id} ${name}`.toLowerCase(); return /school|board/.test(x) ? "school" : /entr/.test(x) ? "entrance" : /univ/.test(x) ? "university" : /govt|gov|job/.test(x) ? "govt" : "school"; };
export const ICON: Record<string, string> = {   // rounded line icons (Lucide style)
  school: "M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z",
  entrance: "M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20zM12 6a6 6 0 1 0 0 12 6 6 0 1 0 0-12zM12 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4z",
  university: "M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0zM22 10v6M6 12.5V16a6 3 0 0 0 12 0v-3.5",
  govt: "M10 18v-7M14 18v-7M18 18v-7M6 18v-7M3 22h18M11.12 2.198a2 2 0 0 1 1.76.006l7.866 3.847c.476.233.31.949-.22.949H3.474c-.53 0-.695-.716-.22-.949z",
};

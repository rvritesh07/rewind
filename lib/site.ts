// Brand settings only. No exam data lives here.
export const SITE = {
  name: "Rewind",
  description: "Find, view and download previous year question papers from the last 10 years for boards, entrance exams, universities and government jobs.",
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
};
export const CURRENT_YEAR = new Date().getFullYear();
export const YEARS_BACK = 10;

import { SITE } from "./site";
// What goes out when someone shares. Plain text for the phone's own share sheet (any app); the WhatsApp version puts the
// link on its own last line so WhatsApp builds the big preview card, and *stars* make it bold there.
export type ShareData = { title: string; text: string; url: string; wa: string };
export const SITE_SHARE: ShareData = {
  title: "Rewind — free previous year question papers",
  text: "Rewind — free previous year question papers for boards, entrance tests, university semesters and govt job exams. Search, open and download in seconds.",
  url: SITE.url,
  wa: `*Rewind* — free previous year question papers\nBoards, entrance tests, university semesters and govt job exams. Search, open and download in seconds.\n\n${SITE.url}`,
};
export const paperShare = (title: string, url: string): ShareData => ({
  title: `${title} question paper`, text: `${title} question paper — free PDF on Rewind.`, url,
  wa: `*${title} question paper*\nFree PDF on Rewind — open, download or save it for later.\n\n${url}`,
});

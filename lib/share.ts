import { SITE } from "./site";
// What goes into WhatsApp when someone shares. The link sits on its own last line so WhatsApp builds the big preview
// card from it (the picture comes from the page's preview image); *stars* make WhatsApp show bold text.
export const SITE_SHARE_TEXT = `*Rewind* — free previous year question papers\nBoards, entrance tests, university semesters and govt job exams. Search, open and download in seconds.\n\n${SITE.url}`;
export const paperShareText = (title: string, url: string) => `*${title} question paper*\nFree PDF on Rewind — open, download or save it for later.\n\n${url}`;
export const wa = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

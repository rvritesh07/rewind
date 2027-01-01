import { SITE } from "./site";
// What goes out when someone shares. Plain text for the phone's own share sheet (any app); the WhatsApp version puts the
// link on its own last line so WhatsApp builds the big preview card, and *stars* make it bold there.
export type ShareData = { title: string; text: string; url: string; wa: string };
// Short on purpose: the link's own preview card (picture, name, one line) already says what Rewind is.
export const SITE_SHARE: ShareData = {
  title: "Rewind", text: "Every PYQ paper, free on Rewind.", url: SITE.url,
  wa: `*Rewind* · every PYQ paper, free\n${SITE.url}`,
};
export const paperShare = (title: string, url: string): ShareData => {
  const link = `${url}?s=share`; // so Analytics can tell a shared link from someone typing the address
  return { title: `${title} question paper`, text: `${title} question paper on Rewind.`, url: link, wa: `*${title}* question paper\n${link}` };
};

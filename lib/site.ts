// Brand settings only. No exam data lives here.
export const SITE = {
  name: "Rewind",
  description: "Find, view and download previous year question papers from the last 10 years for boards, entrance exams, universities and government jobs.",
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
};
export const CURRENT_YEAR = new Date().getFullYear();
export const YEARS_BACK = 10;

// Donations. Set in Vercel (plain env vars, not secrets — they're shown on the page anyway):
//   NEXT_PUBLIC_UPI_ID      e.g. yourname@okaxis  (GPay / PhonePe / Paytm, for students in India)
//   NEXT_PUBLIC_PAYPAL_ME   e.g. yourname          (paypal.me/yourname, for supporters abroad)
export const DONATE = {
  upi: (process.env.NEXT_PUBLIC_UPI_ID || "").trim(),
  upiName: (process.env.NEXT_PUBLIC_UPI_NAME || "Rewind").trim(),
  paypal: (process.env.NEXT_PUBLIC_PAYPAL_ME || "").trim().replace(/^https?:\/\/(www\.)?paypal\.me\//i, "").replace(/\/.*$/, ""),
};
export const donateOn = () => Boolean(DONATE.upi || DONATE.paypal);

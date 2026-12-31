// Brand settings only. No exam data lives here.
export const SITE = {
  name: "Rewind",
  description: "Every previous year paper in one place: boards, universities and entrance exams. Read free and download the PDF.",
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  // the addresses people write to (Cloudflare Email Routing forwards them to the team's inbox); emails the site sends
  // come from no-reply@rewindpyq.com (MAIL_FROM, sent through Brevo) with replies going to hello@
  email: "hello@rewindpyq.com",
  support: "support@rewindpyq.com",
  removals: "removals@rewindpyq.com",
  // what the two weekly emails and the festival ones come from (lib/digest); a reply goes to support@
  marketing: "marketing@rewindpyq.com",
  instagram: "https://www.instagram.com/rewindpyq",
  // who runs Rewind (shown on Contact)
  owner: "Ritesh Kumar",
};

// Rewind Plus (shown on /plus; checkout comes later)
export const PLANS = [
  { id: "month", name: "Monthly", price: 29, per: "/month", days: 30, note: "One payment for a month. Never renews.", best: false },
  { id: "exam", name: "Exam pass", price: 79, per: "/3 months", days: 90, note: "One payment for 3 months. Never renews.", best: true },
] as const;
export type PlanId = (typeof PLANS)[number]["id"];
/** Plus checkout: "on" once Razorpay is live (a GitHub variable). Until then only the team can try it, with test keys. */
export const PLUS_ON = process.env.NEXT_PUBLIC_PLUS === "on";
export const CURRENT_YEAR = new Date().getFullYear();
export const YEARS_BACK = 10;

// Donations. Set in the deploy workflow or wrangler.jsonc vars (plain env vars, not secrets — they're shown on the page anyway):
//   NEXT_PUBLIC_UPI_ID      e.g. yourname@okaxis  (GPay / PhonePe / Paytm, for students in India)
//   NEXT_PUBLIC_PAYPAL_ME   e.g. yourname          (paypal.me/yourname, for supporters abroad)
export const DONATE = {
  upi: (process.env.NEXT_PUBLIC_UPI_ID || "").trim(),
  merchant: process.env.NEXT_PUBLIC_UPI_MERCHANT === "1", // set to 1 once the UPI ID is a business/merchant ID: then one-tap pay is safe
  upiName: (process.env.NEXT_PUBLIC_UPI_NAME || "Rewind").trim(),
  paypal: (process.env.NEXT_PUBLIC_PAYPAL_ME || "").trim().replace(/^https?:\/\/(www\.)?paypal\.me\//i, "").replace(/\/.*$/, ""),
};
export const donateOn = () => Boolean(DONATE.upi || DONATE.paypal);

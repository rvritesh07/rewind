// Brand settings only. No exam data lives here.
export const SITE = {
  name: "Rewind",
  description: "Find, view and download previous year question papers from the last 10 years for boards, entrance exams, universities and government jobs.",
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  // the addresses people write to (Cloudflare Email Routing forwards them to the team's inbox); emails the site sends
  // come from no-reply@rewindpyq.com (MAIL_FROM, sent through Brevo) with replies going to hello@
  email: "hello@rewindpyq.com",
  support: "support@rewindpyq.com",
  removals: "removals@rewindpyq.com",
  // who runs Rewind (shown on Contact; the payment provider checks it against our KYC)
  owner: "Ritesh Kumar",
  phone: "", // e.g. "+91 98765 43210"
  address: "Nunbatta Mohli Tola, Godda, Jharkhand 814156",
};

// Rewind Plus (shown on /plus; checkout comes later)
export const PLANS = [
  { id: "month", name: "Monthly", price: 29, per: "/month", note: "Renews every month. Cancel anytime.", best: false },
  { id: "exam", name: "Exam pass", price: 99, per: "/3 months", note: "One payment for 3 months. Never renews.", best: true },
];
export const CURRENT_YEAR = new Date().getFullYear();
export const YEARS_BACK = 10;

// Donations. Set in Vercel (plain env vars, not secrets — they're shown on the page anyway):
//   NEXT_PUBLIC_UPI_ID      e.g. yourname@okaxis  (GPay / PhonePe / Paytm, for students in India)
//   NEXT_PUBLIC_PAYPAL_ME   e.g. yourname          (paypal.me/yourname, for supporters abroad)
export const DONATE = {
  upi: (process.env.NEXT_PUBLIC_UPI_ID || "").trim(),
  merchant: process.env.NEXT_PUBLIC_UPI_MERCHANT === "1", // set to 1 once the UPI ID is a business/merchant ID: then one-tap pay is safe
  upiName: (process.env.NEXT_PUBLIC_UPI_NAME || "Rewind").trim(),
  paypal: (process.env.NEXT_PUBLIC_PAYPAL_ME || "").trim().replace(/^https?:\/\/(www\.)?paypal\.me\//i, "").replace(/\/.*$/, ""),
};
export const donateOn = () => Boolean(DONATE.upi || DONATE.paypal);

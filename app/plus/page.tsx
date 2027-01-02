import Link from "@/components/Link";
import PlusPlans from "./PlusPlans";
import "./plus.css";

export const metadata = { alternates: { canonical: "/plus" }, title: "Support Rewind", description: "Help keep every question paper free to read. Supporters get Rewind Plus: no daily limits, from ₹29." };

// Supporting Rewind, in one column: why, how long, one button, what Plus adds. Reading papers is free for everyone either
// way; Plus only lifts the daily limits.
export default function Plus() {
  return (
    <main className="wrap rw-page px">
      <PlusPlans />
      <p className="px-fine">
        Taxes included, paid securely through Razorpay. Not a tax-deductible donation. <Link href="/refunds">Refunds</Link> · <Link href="/terms">Terms</Link>
      </p>
    </main>
  );
}

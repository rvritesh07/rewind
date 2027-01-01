import type { Metadata } from "next";
import Scene from "@/components/Scene";
import { unsubWho } from "@/lib/mail";
import "./unsub.css";

export const metadata: Metadata = { title: "Email preferences", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Where an email's "Unsubscribe" leads: one clear button, and a way back. Receipts and sign-in emails keep coming.
export default async function Unsubscribe(props: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await props.searchParams;
  const email = await unsubWho(sp.e || null, sp.t || null);
  const q = `e=${encodeURIComponent(sp.e || "")}&t=${encodeURIComponent(sp.t || "")}`;
  return (
    <main className="wrap rw-state unsub">
      <Scene d="mail" size={150} />
      {!email ? <><h1>This link has expired.</h1><p>Open the latest email from Rewind and use its unsubscribe link.</p></>
        : sp.err || sp.errb ? <><h1>That didn&apos;t go through.</h1><p>Nothing changed for <b>{email}</b>. Please try again in a moment.</p>
          <form method="post" action={`/api/unsubscribe?${q}${sp.errb ? "&undo=1" : ""}`}><button className="rw-btn ink">Try again</button></form></>
        : sp.done ? <><h1>You&apos;re unsubscribed.</h1><p>No more updates to <b>{email}</b>. Receipts and sign-in emails will still arrive.</p>
          <form method="post" action={`/api/unsubscribe?${q}&undo=1`}><button className="rw-btn line">Subscribe again</button></form></>
        : sp.back ? <><h1>Welcome back.</h1><p>Updates will reach <b>{email}</b> again.</p></>
        : <><h1>Stop Rewind updates?</h1><p>Reminders and news about your papers will stop for <b>{email}</b>. Receipts and sign-in emails will still arrive.</p>
          <form method="post" action={`/api/unsubscribe?${q}`}><button className="rw-btn ink">Unsubscribe</button></form></>}
    </main>
  );
}

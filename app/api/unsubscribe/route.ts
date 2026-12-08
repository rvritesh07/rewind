import { NextResponse } from "next/server";
import { setOptOut, unsubWho } from "@/lib/mail";

// Unsubscribe. POST from the unsubscribe page's button, or Gmail's one-click (List-Unsubscribe-Post). ?undo=1 subscribes
// again. Only a genuine signed link works. GET never changes anything (link scanners open every link in an email).
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const sp = new URL(req.url).searchParams;
  const email = await unsubWho(sp.get("e"), sp.get("t"));
  if (!email) return NextResponse.json({ error: "This link isn't valid." }, { status: 400 });
  const undo = sp.get("undo") === "1";
  const html = (req.headers.get("accept") || "").includes("text/html");
  const back = (x: string) => NextResponse.redirect(new URL(`/unsubscribe?${sp.toString().replace(/&?undo=1/, "")}&${x}=1`, req.url), 303);
  // a failed save goes back to the page with a "try again" line, not a bare server error
  try { await setOptOut(email, !undo); } catch { return html ? back(undo ? "errb" : "err") : NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 503 }); }
  if (html) return back(undo ? "back" : "done");
  return NextResponse.json({ ok: true });
}

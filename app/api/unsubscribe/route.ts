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
  await setOptOut(email, !undo);
  if ((req.headers.get("accept") || "").includes("text/html")) return NextResponse.redirect(new URL(`/unsubscribe?${sp.toString().replace(/&?undo=1/, "")}&${undo ? "back" : "done"}=1`, req.url), 303);
  return NextResponse.json({ ok: true });
}

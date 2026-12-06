"use client";
// The paper page's "Ask Revi about this paper": opens the Revi panel that AiHelper already draws on the page.
import ReviMark from "./revi/ReviMark";

export default function AskRevi({ label }: { label: string }) {
  return <button type="button" className="btn rw-revi" onClick={() => dispatchEvent(new Event("revi:open"))}><ReviMark size={22} mode="still" />{label}</button>;
}

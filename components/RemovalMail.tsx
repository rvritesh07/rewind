"use client";
import { useEffect, useState } from "react";
import { SITE } from "@/lib/site";

/** The removal email, with the paper's link filled in when its page sent them here (/removal#paper=<id>). */
export default function RemovalMail() {
  const [id, setId] = useState("");
  useEffect(() => setId(/^#paper=([0-9a-f-]{36})$/i.exec(location.hash)?.[1] || ""), []);
  const body = [
    "Hello Rewind team,", "",
    `Paper link(s): ${id ? `${SITE.url}/paper/${id}` : "(paste the link of each paper here)"}`,
    "Who I am / who I represent: ", "What I own (for example: our website's copy, our watermark, our typed version): ",
    "Where the original is published (link, if any): ", "",
    "I confirm the information above is correct.",
  ].join("\n");
  return <a className="main" href={`mailto:${SITE.removals}?subject=${encodeURIComponent("Removal request" + (id ? ` · ${id}` : ""))}&body=${encodeURIComponent(body)}`}>Email a removal request</a>;
}

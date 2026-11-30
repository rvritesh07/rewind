import { SITE } from "@/lib/site";

export const metadata = { title: "Removal and copyright requests", description: "How to ask Rewind to take down a paper you own." };

// A plain page for anyone who owns a paper on Rewind and wants it taken down. The paper page links here with ?paper=<id>,
// so the email arrives with the paper's link already filled in.
export default async function Removal(props: { searchParams: Promise<{ paper?: string }> }) {
  const searchParams = await props.searchParams;
  const id = /^[0-9a-f-]{36}$/i.test(searchParams.paper || "") ? searchParams.paper : "";
  const link = id ? `${SITE.url}/paper/${id}` : "";
  const body = [
    "Hello Rewind team,", "",
    `Paper link(s): ${link || "(paste the link of each paper here)"}`,
    "Who I am / who I represent: ", "What I own (for example: our website's copy, our watermark, our typed version): ",
    "Where the original is published (link, if any): ", "",
    "I confirm the information above is correct.",
  ].join("\n");
  const mail = `mailto:${SITE.email}?subject=${encodeURIComponent("Removal request" + (id ? ` · ${id}` : ""))}&body=${encodeURIComponent(body)}`;
  return (
    <main className="wrap legal">
      <h1>Removal and copyright requests</h1>
      <p>Rewind collects past question papers so students can practise for free. Most papers come straight from board and university websites. Some come from other study websites or from students, and each paper page says where it came from.</p>
      <p>If a paper on Rewind is yours — your scan, your typed copy, your watermark — and you do not want it here, tell us and we will remove it.</p>
      <h2>How to ask</h2>
      <ul>
        <li>Send an email to <a href={mail}>{SITE.email}</a>. The button below fills in a short form for you.</li>
        <li>Include the link of each paper, who you are, and what you own.</li>
        <li>We reply by email and take the paper down if the request checks out.</li>
      </ul>
      <p><a className="btn" href={mail}>Email a removal request</a></p>
      <h2>Wrong or broken paper?</h2>
      <p>If a paper is the wrong year, the wrong subject, has missing pages or does not open, use &ldquo;Report a problem&rdquo; on that paper&apos;s page — it reaches the same inbox.</p>
    </main>
  );
}

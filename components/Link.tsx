import NextLink from "next/link";
import type { ComponentProps } from "react";

// Every link on Rewind: no prefetch. Our pages are built per visit, so Next's prefetch (each link that scrolls into view,
// e.g. the footer's board list) would build pages nobody opened and spend the server's CPU allowance. A tap still opens
// the page straight away with its loading screen.
export default function Link(p: ComponentProps<typeof NextLink>) { return <NextLink prefetch={false} {...p} />; }

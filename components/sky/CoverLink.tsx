"use client";
// A cover in the home hero. Opening it grows the sheet you clicked into the page: a copy of the cover rises and fades
// while a page-coloured sheet opens out from it to fill the screen, and the paper's page shows through as the sheet
// fades. A plain link without JavaScript, for a new tab (ctrl / cmd / middle click) and with reduced motion.
import { useRouter } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import Link from "@/components/Link";

const EASE = "cubic-bezier(.2, .8, .2, 1)";

export default function CoverLink({ href, label, children }: { href: string; label: string; children: ReactNode }) {
  const router = useRouter();
  const open = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.preventDefault();
    const el = e.currentTarget, r = el.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    const veil = document.createElement("div");
    veil.className = "rw-veil";
    veil.setAttribute("aria-hidden", "true");
    const copy = el.cloneNode(true) as HTMLElement;
    copy.removeAttribute("href");
    Object.assign(copy.style, { position: "fixed", left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, margin: "0", animation: "none" });
    veil.append(copy);
    document.body.append(veil);
    const from = `inset(${r.top}px ${W - r.right}px ${Math.max(0, H - r.bottom)}px ${r.left}px round 12px)`;
    const grow = veil.animate([{ clipPath: from }, { clipPath: "inset(0px round 0px)" }], { duration: 420, easing: EASE, fill: "forwards" });
    copy.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(-24px) scale(1.04)", opacity: 0 }], { duration: 300, easing: EASE, fill: "forwards" });
    router.push(href);
    // fade the sheet once it has filled the screen and the paper's page (or its loading view) is in place
    const start = performance.now();
    const done = () => veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: "ease-out", fill: "forwards" }).finished.then(() => veil.remove());
    const wait = () => (location.pathname === href || performance.now() - start > 4000 ? grow.finished.then(done) : requestAnimationFrame(wait));
    wait();
  };
  return <Link className="rw-cover" href={href} aria-label={label} onClick={open}>{children}</Link>;
}

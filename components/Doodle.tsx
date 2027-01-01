"use client";
// A hand-drawn, wobbling doodle (lib/doodles). It's drawn into the page's own HTML, so it shows with the words. Asked for
// by name: Next sends every page the 404 page's props too, and a whole drawing there would weigh on all of them.
import { ink } from "@/lib/doodle";
import * as doodles from "@/lib/doodles";
import "./doodle.css";

export default function Doodle({ d, size = 160, still = false }: { d: keyof typeof doodles; size?: number; still?: boolean }) {
  return <svg className={`dd dd-${d}${still ? " still" : ""}`} viewBox="0 0 200 200" width={size} height={size} aria-hidden="true" dangerouslySetInnerHTML={{ __html: ink(doodles[d]) }} />;
}

"use client";
// A page's own hand-drawn scene (lib/scenes): like Doodle, but carried only by the pages that show one.
import { useEffect, useState } from "react";
import { ink } from "@/lib/doodle";
import * as scenes from "@/lib/scenes";
import "./doodle.css";
import "./scene.css";

export type SceneName = keyof typeof scenes;
/** later: drawn once the page is awake, so a drawing far down the home page adds nothing to what loads first. */
export default function Scene({ d, size = 160, later = false }: { d: SceneName; size?: number; later?: boolean }) {
  const [on, setOn] = useState(!later); useEffect(() => setOn(true), []);
  return <svg className={`dd dd-${d}`} viewBox="0 0 200 200" width={size} height={size} aria-hidden="true" dangerouslySetInnerHTML={{ __html: on ? ink(scenes[d]) : "" }} />;
}

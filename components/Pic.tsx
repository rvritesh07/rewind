"use client";
// A picture that shimmers like the rest of the loading page until it has arrived.
import { useEffect, useRef, useState } from "react";

export default function Pic({ className = "", ...p }: React.ImgHTMLAttributes<HTMLImageElement>) {
  const [here, setHere] = useState(false); const el = useRef<HTMLImageElement>(null);
  useEffect(() => { if (el.current?.complete) setHere(true); }, []); // it can arrive (or fail) before the page's scripts do
  const done = () => setHere(true);
  return <img ref={el} alt="" {...p} className={here ? className : `${className} skl`} onLoad={done} onError={done} />;
}

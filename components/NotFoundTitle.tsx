"use client";
import { useEffect } from "react";
// Any "not found" screen says so in the browser tab too (some routes can only set it after the page has started).
export default function NotFoundTitle() { useEffect(() => { document.title = "Page not found | Rewind"; }, []); return null; }

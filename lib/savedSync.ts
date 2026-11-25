"use client";
// Saved papers live on the device (localStorage) for everyone. When a student signs in, the account becomes the
// source of truth: device saves are merged in ONCE, at the moment of signing in on that device. After that the
// device only mirrors the account, so a paper removed on the phone stays removed on the laptop too (before, every
// page load re-uploaded the device list and brought removed papers back).
import { db } from "@/lib/db/client";
import { supabase, isConfigured } from "./supabase";

const KEY = "rw.saved";
const OWNER = "rw.saved.owner"; // which account this device's list already mirrors
export function readSaved(): string[] { try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } }
export function writeSaved(ids: string[]) { try { localStorage.setItem(KEY, JSON.stringify(Array.from(new Set(ids)))); window.dispatchEvent(new Event("rw-saved")); } catch {} }
const getOwner = () => { try { return localStorage.getItem(OWNER); } catch { return null; } };
const setOwner = (v: string | null) => { try { v ? localStorage.setItem(OWNER, v) : localStorage.removeItem(OWNER); } catch {} };

let userId: string | null = null;
let started = false;
let edits = 0; // bumps on every save/remove so a slower server read never overwrites a newer tap
let lastPull = 0;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function pull(merge: boolean) {
  const sb = supabase(); if (!sb || !userId) return;
  const uid = userId; const at = edits; lastPull = Date.now();
  const { data, error } = await db.rpc("merge_saved", { p_ids: merge ? readSaved().filter((x) => UUID.test(x)) : [] });
  if (error || !Array.isArray(data) || uid !== userId || at !== edits) return;
  setOwner(uid);
  writeSaved(data.map((r: string | { merge_saved: string }) => (typeof r === "string" ? r : r.merge_saved)));
}

export function startSync() {
  if (started || !isConfigured || typeof window === "undefined") return; started = true;
  const sb = supabase(); if (!sb) return;
  sb.auth.onAuthStateChange((event, session) => {
    const uid = session?.user?.id || null;
    if (uid && uid !== userId) {
      userId = uid;
      // merge the device list only the first time this account is used on this device; otherwise just mirror it
      const merge = getOwner() !== uid;
      setTimeout(() => { pull(merge).catch(() => {}); }, 0);
    }
    if (!uid && userId) { userId = null; if (event === "SIGNED_OUT") { setOwner(null); writeSaved([]); } }
    if (!uid) userId = null;
    window.dispatchEvent(new Event("rw-auth"));
  });
  // coming back to the tab: pick up changes made on another device
  const refresh = () => { if (userId && document.visibilityState === "visible" && Date.now() - lastPull > 20000) pull(false).catch(() => {}); };
  document.addEventListener("visibilitychange", refresh); window.addEventListener("focus", refresh);
}

export function currentUser() { return userId; }

export async function toggleSaved(id: string) {
  const cur = readSaved(); const on = cur.includes(id); edits++;
  writeSaved(on ? cur.filter((x) => x !== id) : [id, ...cur]);
  const sb = supabase(); if (!sb || !userId) return;
  const res = on
    ? await db.from("saved_papers").delete().eq("user_id", userId).eq("paper_id", id)
    : await db.from("saved_papers").upsert({ user_id: userId, paper_id: id }, { onConflict: "user_id,paper_id", ignoreDuplicates: true });
  if (res.error) { edits++; const now = readSaved(); writeSaved(on ? [id, ...now] : now.filter((x) => x !== id)); } // undo just this tap
}

import { useEffect, useState } from "react";
// The view inside a section lives in the address (?view=…), so refresh, Back and links keep it.
export const useView = <K extends string>(keys: readonly K[], first: K): [K, (k: K) => void] => {
  const read = () => { const q = new URLSearchParams(location.search).get("view") as K | null; return q && keys.includes(q) ? q : first; };
  const [v, setV] = useState<K>(first);
  useEffect(() => { const f = () => setV(read()); f(); addEventListener("popstate", f); return () => removeEventListener("popstate", f); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: K) => { if (k === v) return; setV(k); const u = new URL(location.href); u.searchParams.set("view", k); history.pushState(null, "", u); };
  return [v, set];
};

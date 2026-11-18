// Rewind has ONE look setting (Menu → Look): Auto, Day, Dusk or Night. Each look is the whole app — the sky on the
// home page AND the light/dark colours everywhere — so the two can never disagree.
//   Day   → day sky, light app        Dusk → evening sky, light app        Night → night sky, dark app
//   Auto  → phone in dark mode: Night. Otherwise by the clock: Day until 5 pm, Dusk until 7 pm, Night until 5 am.
// The same rules run before the first paint (LOOK_SCRIPT, inlined in app/layout.tsx), so nothing flashes.
export const NIGHT_FROM = 19, DUSK_FROM = 17, DAY_FROM = 5;
export type Look = "day" | "sunset" | "night";
export type LookPick = Look | null;   // null = Auto
export const pickedLook = (): LookPick => (document.cookie.match(/(?:^|; )look=(day|sunset|night)/)?.[1] as Look) || null;

export function autoLook(): Look {
  const h = new Date().getHours();
  if (matchMedia("(prefers-color-scheme: dark)").matches || h >= NIGHT_FROM || h < DAY_FROM) return "night";
  return h >= DUSK_FROM ? "sunset" : "day";
}

export function applyLook() {
  const d = document.documentElement; const pick = pickedLook(); const look = pick || autoLook();
  d.dataset.theme = look === "night" ? "dark" : "light";
  if (pick) delete d.dataset.auto; else d.dataset.auto = "1";
  const changed = d.dataset.sky !== look; d.dataset.sky = look;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", look === "night" ? "#0D1224" : "#EAF4FE"));
  if (changed) window.dispatchEvent(new Event("rw-sky"));
}

export function setLook(p: LookPick) {
  document.cookie = p ? `look=${p}; path=/; max-age=31536000; samesite=lax` : "look=; path=/; max-age=0; samesite=lax";
  applyLook();
}

/** Inline, before first paint. Also turns the old separate settings (theme= / sky= cookies) into the one look. */
export const LOOK_SCRIPT = `(function(){try{var d=document.documentElement,c=document.cookie,h=new Date().getHours(),Y="; path=/; max-age=31536000; samesite=lax";
var k=c.match(/(?:^|; )look=(day|sunset|night)/),L=k&&k[1];
if(!L){var os=c.match(/(?:^|; )sky=(day|sunset|night)/),ot=c.match(/(?:^|; )theme=(dark|light)/);
 if(os)L=os[1];else if(ot)L=ot[1]==="dark"?"night":(h>=${DUSK_FROM}||h<${DAY_FROM}?"sunset":"day");
 if(L)document.cookie="look="+L+Y}
if(/(?:^|; )(sky|theme)=/.test(c)){document.cookie="sky=; path=/; max-age=0";document.cookie="theme=; path=/; max-age=0"}
var auto=!L;if(auto)L=(matchMedia("(prefers-color-scheme: dark)").matches||h>=${NIGHT_FROM}||h<${DAY_FROM})?"night":h>=${DUSK_FROM}?"sunset":"day";
d.dataset.theme=L==="night"?"dark":"light";if(auto)d.dataset.auto="1";d.dataset.sky=L;
d.dataset.tod=h<5?"late":h<12?"morning":h<${DUSK_FROM}?"afternoon":h<${NIGHT_FROM}?"evening":"night";
if(location.pathname.indexOf("/admin")===0)d.classList.add("admin-on");var home=location.pathname==="/";if(home&&scrollY<60){d.classList.add("sky-home-on","sky-top");d.style.setProperty("--hdr","0")}
if(home){var l=document.createElement("link");l.rel="preload";l.as="image";l.href="/sky/sky-"+L+".avif";l.setAttribute("fetchpriority","high");document.head.appendChild(l)}}catch(e){}})();`;

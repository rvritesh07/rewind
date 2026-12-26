// Rewind has ONE look setting (Menu → Look): Auto, Day, Dusk or Night. Each look is the whole app — the sky on the
// home page AND the light/dark colours everywhere — so the two can never disagree.
//   Day   → day sky, light app        Dusk → evening sky, light app        Night → night sky, dark app
//   Auto  → by the clock, always a light app: Day from 5 am, Dusk from 5 pm. The phone's dark mode is NOT followed —
//           Night (the dark app) is only ever a student's own choice in Menu → Look.
// The same rules run before the first paint (LOOK_SCRIPT, inlined in app/layout.tsx), so nothing flashes.
export const NIGHT_FROM = 19, DUSK_FROM = 17, DAY_FROM = 5;
export type Look = "day" | "sunset" | "night";
export type LookPick = Look | null;   // null = Auto
export const pickedLook = (): LookPick => (document.cookie.match(/(?:^|; )look=(day|sunset|night)/)?.[1] as Look) || null;

export function autoLook(): Look {
  const h = new Date().getHours();
  return h >= DUSK_FROM || h < DAY_FROM ? "sunset" : "day";
}

export function applyLook() {
  const d = document.documentElement; const pick = pickedLook(); const look = pick || autoLook();
  d.dataset.theme = look === "night" ? "dark" : "light";
  if (pick) delete d.dataset.auto; else d.dataset.auto = "1";
  const changed = d.dataset.sky !== look; d.dataset.sky = look;
  if (changed) window.dispatchEvent(new Event("rw-sky"));
}

export function setLook(p: LookPick) {
  document.cookie = p ? `look=${p}; path=/; max-age=31536000; samesite=lax` : "look=; path=/; max-age=0; samesite=lax";
  applyLook();
}

/** Inline, before first paint. `bar` keeps the phone's status bar in the look's colour: Next puts the light one back on
 *  every page change, so it is watched rather than set once. Also turns the old separate settings (theme= / sky= cookies) into the one look. */
export const LOOK_SCRIPT = `(function(){try{var d=document.documentElement,c=document.cookie,h=new Date().getHours(),Y="; path=/; max-age=31536000; samesite=lax";
var k=c.match(/(?:^|; )look=(day|sunset|night)/),L=k&&k[1];
if(!L){var os=c.match(/(?:^|; )sky=(day|sunset|night)/),ot=c.match(/(?:^|; )theme=(dark|light)/);
 if(os)L=os[1];else if(ot)L=ot[1]==="dark"?"night":(h>=${DUSK_FROM}||h<${DAY_FROM}?"sunset":"day");
 if(L)document.cookie="look="+L+Y}
if(/(?:^|; )(sky|theme)=/.test(c)){document.cookie="sky=; path=/; max-age=0";document.cookie="theme=; path=/; max-age=0"}
var auto=!L;if(auto)L=(h>=${DUSK_FROM}||h<${DAY_FROM})?"sunset":"day";
d.dataset.theme=L==="night"?"dark":"light";if(auto)d.dataset.auto="1";d.dataset.sky=L;
var bar=function(){var w=d.dataset.bar||(d.dataset.theme==="dark"?"#111214":"#EAF4FE");document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){if(m.content!==w)m.content=w})};
new MutationObserver(bar).observe(document.head,{childList:true,subtree:true,attributes:true,attributeFilter:["content"]});
new MutationObserver(bar).observe(d,{attributes:true,attributeFilter:["data-theme","data-bar"]});bar();
d.dataset.tod=h<5?"late":h<12?"morning":h<${DUSK_FROM}?"afternoon":h<${NIGHT_FROM}?"evening":"night";
if(location.pathname.indexOf("/admin")===0)d.classList.add("admin-on")}catch(e){}})();`;

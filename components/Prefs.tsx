"use client";
// The preference rows (notifications, language, dark mode), shared by the header menu and the account page's
// "Settings & more" dropdown. Each place mounts it fresh when it opens, so it shows what is set right now.
import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import type { Lang } from "@/lib/i18n";
import { pickedLook, setLook } from "@/lib/theme";
import { openNotify, pushOn, pushSupported, turnOff } from "@/lib/push";

const T = {
  en: { language: "Language", dark: "Dark mode", notif: "Notifications" },
  hi: { language: "भाषा", dark: "डार्क मोड", notif: "नोटिफ़िकेशन" },
};

/** An on/off switch with its label (role="switch", so screen readers say "on" / "off"). */
function Switch({ label, on, flip }: { label: string; on: boolean; flip: (on: boolean) => void }) {
  const id = useId();
  return <div className="rw-pref"><span id={id}>{label}</span><button type="button" className="rw-sw" role="switch" aria-checked={on} aria-labelledby={id} onClick={() => flip(!on)}><i /></button></div>;
}

/** onNotify runs just before switching notifications on (the header menu closes itself so the phone's Allow box shows). */
export default function Prefs({ lang, onNotify }: { lang: Lang; onNotify?: () => void }) {
  const t = T[lang]; const router = useRouter();
  // dark mode is the "night" look; off goes back to Auto, which is always a light app (lib/theme.ts)
  const [dark, setDark] = useState(false);
  const [notif, setNotif] = useState<boolean | null>(null);
  useEffect(() => { setDark(pickedLook() === "night"); setNotif(pushSupported() ? pushOn() : null); }, []);
  const chooseDark = (on: boolean) => { setDark(on); setLook(on ? "night" : null); };
  const chooseNotif = (on: boolean) => { if (on) { onNotify?.(); openNotify(); } else { setNotif(false); void turnOff(); } };
  const setLang = (l: Lang) => { if (l === lang) return; document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`; router.refresh(); };
  return <>
    {notif !== null && <Switch label={t.notif} on={notif} flip={chooseNotif} />}
    <Switch label={t.dark} on={dark} flip={chooseDark} />
    <div className="rw-pref"><span>{t.language}</span>
      <div className="rw-seg" role="group" aria-label={t.language}>
        <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>English</button>
        <button type="button" aria-pressed={lang === "hi"} onClick={() => setLang("hi")}>हिंदी</button>
      </div></div>
  </>;
}

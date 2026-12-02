"use client";
// The preference rows (notifications, language, look), shared by the header menu and the account page's
// "Settings & more" dropdown. Each place mounts it fresh when it opens, so it shows what is set right now.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Lang } from "@/lib/i18n";
import { pickedLook, setLook, type LookPick } from "@/lib/theme";
import { openNotify, pushOn, pushSupported, turnOff } from "@/lib/push";

const T = {
  en: { language: "Language", look: "Look", lookName: { auto: "Auto", day: "Day", sunset: "Dusk", night: "Night" }, notif: "Notifications", nOn: "On", nOff: "Off", lookTip: { auto: "Day sky by day, evening sky after 5 pm.", day: "Always the bright day sky and light pages.", sunset: "Always the evening sky and light pages.", night: "Always the night sky and dark pages — easy on the eyes." } },
  hi: { language: "भाषा", look: "लुक", lookName: { auto: "ऑटो", day: "दिन", sunset: "शाम", night: "रात" }, notif: "नोटिफ़िकेशन", nOn: "चालू", nOff: "बंद", lookTip: { auto: "दिन में दिन का आसमान, शाम 5 बजे के बाद शाम का।", day: "हमेशा दिन का आसमान और लाइट पेज।", sunset: "हमेशा शाम का आसमान और लाइट पेज।", night: "हमेशा रात का आसमान और डार्क पेज — आँखों के लिए आरामदायक।" } },
};

/** onNotify runs just before switching notifications on (the header menu closes itself so the phone's Allow box shows). */
export default function Prefs({ lang, onNotify }: { lang: Lang; onNotify?: () => void }) {
  const t = T[lang]; const router = useRouter();
  // the look switch shows what is on screen now and flips it; "Auto" goes back to the phone + clock
  const [look, setLookS] = useState<LookPick>(null);
  const [notif, setNotif] = useState<boolean | null>(null);
  useEffect(() => { setLookS(pickedLook()); setNotif(pushSupported() ? pushOn() : null); }, []);
  const chooseLook = (x: LookPick) => { setLookS(x); setLook(x); };
  const chooseNotif = (on: boolean) => { if (on) { onNotify?.(); openNotify(); } else { setNotif(false); void turnOff(); } };
  const setLang = (l: Lang) => { if (l === lang) return; document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`; router.refresh(); };
  return <>
    {notif !== null && <div className="um-row"><span>{t.notif}</span>
      <div className="um-seg" role="group" aria-label={t.notif}>
        <button type="button" aria-pressed={notif} onClick={() => chooseNotif(true)}>{t.nOn}</button>
        <button type="button" aria-pressed={!notif} onClick={() => chooseNotif(false)}>{t.nOff}</button>
      </div></div>}
    <div className="um-row"><span>{t.language}</span>
      <div className="um-seg" role="group" aria-label={t.language}>
        <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>English</button>
        <button type="button" aria-pressed={lang === "hi"} onClick={() => setLang("hi")}>हिंदी</button>
      </div></div>
    <div className="um-row um-look-row"><span>{t.look}</span>
      <div className="um-seg um-look" role="group" aria-label={t.look}>
        {([null, "day", "sunset", "night"] as LookPick[]).map((x) => <button key={x || "auto"} type="button" aria-pressed={look === x} onClick={() => chooseLook(x)} title={t.lookTip[x || "auto"]} aria-label={t.lookName[x || "auto"]}>
          <i className={`lk lk-${x || "auto"}`} aria-hidden="true" /><span>{t.lookName[x || "auto"]}</span></button>)}
      </div></div>
  </>;
}

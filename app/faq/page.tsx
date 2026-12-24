import type { ReactNode } from "react";
import Link from "@/components/Link";
import { InfoPage, Section } from "@/components/Info";
import { getLang } from "@/lib/lang";
import { FREE, REWARDS } from "@/lib/passRule";
import { PLANS } from "@/lib/site";

export const metadata = { alternates: { canonical: "/faq" }, title: "Help & FAQs", description: "Quick answers about finding, reading and downloading question papers on Rewind, Revi, uploads and your account." };

// Every answer here is a promise: when a rule changes (accounts, limits, notifications, uploads), change its answer too.
type QA = [q: string, a: ReactNode];

const EN: QA[] = [
  ["How do I find my paper?", <>Search for your board, college, class or subject, then pick the year. You can also <Link href="/papers">browse all papers</Link>.</>],
  ["My paper isn't here. What can I do?", <><Link href="/request">Request it</Link> and we'll look for it. Sign in first and we'll tell you when it's added.</>],
  ["Are these real exam papers?", "Yes, they are question papers from past exams. They come from boards, universities, study sites and students. We've typed some of them out so they're easier to read."],
  ["Why does a paper have pen marks on it?", "Some scans are of a student's own copy. The ticks are that student's answers and can be wrong, so don't treat them as an answer key."],
  ["Is Rewind free?", "Yes. You can read any paper free, without an account. Downloading needs an account, which is also free."],
  ...(REWARDS ? [["Is there a daily limit?", <>Reading has no limit. Each day you can download {FREE.dl} papers and use Revi on {FREE.revi} new ones. Papers you've already opened this way don't count again, and the count restarts at midnight. It's the same count on all your devices. <Link href="/plus">Rewind Plus</Link> removes both limits, from ₹{PLANS[0].price}.</>] as QA] : []),
  ["Can I read papers without internet?", <>Yes. Save a paper while you're online, and it opens from <Link href="/saved">Saved</Link> later without internet.</>],
  ["How do I put Rewind on my phone?", "On Home, open the menu and tap Install. On an iPhone, open Rewind in Safari, tap Share, then Add to Home Screen."],
  ["A paper is wrong, blurry or won't open", "Open that paper, scroll down and tap “Something wrong with this paper?”. Your message reaches us with the paper's link."],
  ["Do you have answers?", "No, we only keep question papers. Revi, our AI study helper, can explain the questions to you."],
  ["Can I trust Revi's answers?", "Use them to understand a question, then check with your book or teacher. Revi is AI, so it can make mistakes."],
  ["Will these questions come in my exam?", "Nobody can promise that. Past papers show you the pattern and the topics that come up often, so you know what to revise first."],
  ["How do I share a paper?", <><Link href="/upload">Upload</Link> photos or a PDF of all its pages. We check it, then publish it with your first name.</>],
  ["What do I get for sharing a paper?", <>A point on the <Link href="/leaderboard">leaderboard</Link> for every paper we approve.</>],
  ["I didn't get my code by email", "Check your Spam folder, wait a minute, then tap “Resend code”. With a Gmail address you can use “Continue with Google” instead."],
  ["How do I stop notifications or emails?", "For notifications, open the menu on Home and switch them off. For emails, tap “Unsubscribe” at the bottom of any update we send."],
  ["How do I change to Hindi or dark mode?", "On Home, open the menu and look under “Preferences”."],
  ["How do I delete my account?", <>Go to <Link href="/account">your account</Link> and choose “Delete account”. Papers you shared stay, without your name.</>],
  ["Is Rewind an official board or university site?", "No. Rewind is independent and built by students. For exam dates, admit cards and results, check your board or university's own website."],
  ["You have a paper that belongs to me", <>Send us a <Link href="/removal">removal request</Link>. We check it and take the paper down if it's yours.</>],
];

const HI: QA[] = [
  ["मैं अपना पेपर कैसे ढूँढूँ?", <>अपना बोर्ड, कॉलेज, क्लास या विषय सर्च करें, फिर साल चुनें। आप <Link href="/papers">सभी पेपर</Link> भी देख सकते हैं।</>],
  ["मेरा पेपर यहाँ नहीं है। क्या करूँ?", <><Link href="/request">पेपर रिक्वेस्ट करें</Link>, हम उसे ढूँढेंगे। पहले साइन इन कर लें, तो पेपर जुड़ने पर हम आपको बता देंगे।</>],
  ["क्या ये असली परीक्षा के पेपर हैं?", "हाँ, ये पिछली परीक्षाओं के प्रश्न पत्र हैं। ये बोर्ड, यूनिवर्सिटी, स्टडी साइट और स्टूडेंट्स से आते हैं। कुछ पेपर हमने दोबारा टाइप किए हैं, ताकि पढ़ना आसान हो।"],
  ["पेपर पर पेन के निशान क्यों हैं?", "कुछ स्कैन किसी स्टूडेंट की अपनी कॉपी के हैं। निशान उसी स्टूडेंट के जवाब हैं और गलत भी हो सकते हैं, इसलिए उन्हें आंसर की न मानें।"],
  ["क्या Rewind मुफ़्त है?", "हाँ। कोई भी पेपर बिना अकाउंट के मुफ़्त पढ़ें। डाउनलोड के लिए अकाउंट चाहिए, और वह भी मुफ़्त है।"],
  ...(REWARDS ? [["क्या रोज़ की कोई लिमिट है?", <>पढ़ने की कोई लिमिट नहीं है। आप रोज़ {FREE.dl} पेपर डाउनलोड कर सकते हैं और {FREE.revi} नए पेपरों पर Revi चला सकते हैं। जो पेपर आप पहले ऐसे खोल चुके हैं, वे दोबारा नहीं गिने जाते, और गिनती आधी रात को फिर शुरू होती है। आपके सभी डिवाइस पर एक ही गिनती चलती है। <Link href="/plus">Rewind Plus</Link> से दोनों लिमिट हट जाती हैं, ₹{PLANS[0].price} से।</>] as QA] : []),
  ["क्या बिना इंटरनेट पेपर पढ़ सकते हैं?", <>हाँ। इंटरनेट रहते पेपर सेव कर लें, बाद में वह <Link href="/saved">सेव किए पेपर</Link> में बिना इंटरनेट भी खुलेगा।</>],
  ["Rewind को फ़ोन पर कैसे लगाएँ?", "होम पर मेन्यू खोलें और इंस्टॉल दबाएँ। iPhone पर Rewind को Safari में खोलें, Share दबाएँ, फिर Add to Home Screen चुनें।"],
  ["पेपर गलत है, धुंधला है या खुल नहीं रहा", "वह पेपर खोलें, नीचे जाएँ और “इस पेपर में कोई गड़बड़ी?” दबाएँ। आपका मैसेज पेपर के लिंक के साथ हम तक पहुँचेगा।"],
  ["क्या यहाँ जवाब भी मिलते हैं?", "नहीं, हम सिर्फ़ प्रश्न पत्र रखते हैं। Revi, हमारा AI स्टडी हेल्पर, आपको सवाल समझा सकता है।"],
  ["क्या Revi के जवाब पर भरोसा कर सकते हैं?", "उससे सवाल समझें, फिर अपनी किताब या टीचर से मिला लें। Revi AI है, इसलिए उससे गलती हो सकती है।"],
  ["क्या यही सवाल मेरी परीक्षा में आएँगे?", "यह कोई पक्का नहीं कह सकता। पुराने पेपर से पैटर्न और बार-बार आने वाले टॉपिक पता चलते हैं, ताकि आप जानें कि पहले क्या पढ़ना है।"],
  ["मैं पेपर कैसे शेयर करूँ?", <>सारे पेज की फ़ोटो या PDF <Link href="/upload">अपलोड करें</Link>। हम उसे जाँचकर आपके पहले नाम के साथ पब्लिश करते हैं।</>],
  ["पेपर शेयर करने से मुझे क्या मिलेगा?", <>हर मंज़ूर पेपर पर <Link href="/leaderboard">लीडरबोर्ड</Link> में एक पॉइंट।</>],
  ["ईमेल पर कोड नहीं आया", "Spam फ़ोल्डर देखें, एक मिनट रुकें, फिर “कोड फिर भेजें” दबाएँ। अगर आपका ईमेल Gmail है, तो “Google से जारी रखें” भी चुन सकते हैं।"],
  ["नोटिफ़िकेशन या ईमेल कैसे बंद करें?", "नोटिफ़िकेशन होम के मेन्यू से बंद करें। ईमेल के लिए हमारे किसी भी अपडेट ईमेल में सबसे नीचे “Unsubscribe” दबाएँ।"],
  ["हिंदी या डार्क मोड कैसे चालू करें?", "होम पर मेन्यू खोलें और “सेटिंग्स” में देखें।"],
  ["अकाउंट कैसे डिलीट करें?", <><Link href="/account">अपने अकाउंट</Link> में जाकर “अकाउंट डिलीट करें” चुनें। आपके शेयर किए पेपर बिना नाम के रहेंगे।</>],
  ["क्या Rewind किसी बोर्ड या यूनिवर्सिटी की ऑफ़िशियल साइट है?", "नहीं। Rewind स्वतंत्र है और इसे स्टूडेंट्स ने बनाया है। परीक्षा की तारीख, एडमिट कार्ड और रिज़ल्ट के लिए अपने बोर्ड या यूनिवर्सिटी की वेबसाइट देखें।"],
  ["यहाँ मेरा पेपर है, उसे हटवाना है", <><Link href="/removal">हटाने का अनुरोध</Link> भेजें। हम जाँच करेंगे और पेपर आपका हुआ तो हटा देंगे।</>],
];

export default async function Faq() {
  const hi = (await getLang()) === "hi";
  return (
    <InfoPage hi={hi} title={hi ? "मदद और सवाल-जवाब" : "Help & FAQs"} lead={hi ? "सवाल पर टैप करें, जवाब खुल जाएगा।" : "Tap a question to see the answer."}>
      <Section><div className="faq">{(hi ? HI : EN).map(([q, a]) => <details key={q}><summary>{q}<i aria-hidden="true" /></summary><p>{a}</p></details>)}</div></Section>
    </InfoPage>
  );
}

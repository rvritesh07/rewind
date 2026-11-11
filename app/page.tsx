import { cookies } from "next/headers";
import ClassicHome from "@/components/ClassicHome";
import SkyHome from "@/components/sky/SkyHome";

export const dynamic = "force-dynamic";

// Two home designs live side by side. "Sky" is the default; anyone can switch back to "Classic" from the menu
// (Preferences → Style), which sets the `ui` cookie. Setting NEXT_PUBLIC_UI=classic makes Classic the default for everyone.
export default async function Home() {
  const pick = cookies().get("ui")?.value;
  const def = process.env.NEXT_PUBLIC_UI === "classic" ? "classic" : "sky";
  const ui = pick === "classic" || pick === "sky" ? pick : def;
  return ui === "classic" ? <ClassicHome /> : <SkyHome />;
}

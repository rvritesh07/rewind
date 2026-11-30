import { cookies } from "next/headers";
import { DICT, type Lang } from "./i18n";
export async function getLang(): Promise<Lang> { return (await cookies()).get("lang")?.value === "hi" ? "hi" : "en"; }
export async function getDict() { return DICT[await getLang()]; }

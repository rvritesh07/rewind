import { cookies } from "next/headers";
import { DICT, type Lang } from "./i18n";
export function getLang(): Lang { return cookies().get("lang")?.value === "hi" ? "hi" : "en"; }
export function getDict() { return DICT[getLang()]; }

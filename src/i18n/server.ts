import { cookies, headers } from "next/headers";
import { DICTS, LANG_COOKIE, isLang, makeT, type Lang } from "./index";

/** Language from cookie, else browser Accept-Language (hi/ta), else English. */
export async function getLang(): Promise<Lang> {
  const c = (await cookies()).get(LANG_COOKIE)?.value;
  if (isLang(c)) return c;
  const al = ((await headers()).get("accept-language") || "").toLowerCase();
  const first = al.split(",")[0]?.slice(0, 2);
  return isLang(first) ? first : "en";
}

export async function getT() {
  const lang = await getLang();
  return { lang, t: makeT(DICTS[lang]) };
}

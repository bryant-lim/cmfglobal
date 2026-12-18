/** Public pages are bilingual. As on the old site, Chinese pages charge CNY and English pages USD. */
export type Lang = "en" | "zh";
export const toLang = (v: unknown): Lang => (v === "zh" ? "zh" : "en");
export const tr = (lang: Lang) => (en: string, zh: string) => (lang === "zh" ? zh : en);
export const currencyFor = (lang: Lang) => (lang === "zh" ? "CNY" : "USD") as "CNY" | "USD";
export const withLang = (path: string, lang: Lang) => (lang === "zh" ? `${path}${path.includes("?") ? "&" : "?"}lang=zh` : path);
export const fmtDate = (d: Date, lang: Lang) =>
  d.toLocaleDateString(lang === "zh" ? "zh-CN" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Shanghai" });

import type { MetadataRoute } from "next";
const SITE = "https://llm-judge-bias.vercel.app";
export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date(); // the build date: every page is rebuilt from the committed results on each deploy
  return ["", "/cases", "/method"].map((p) => ({ url: `${SITE}${p}`, lastModified, changeFrequency: "monthly" as const }));
}

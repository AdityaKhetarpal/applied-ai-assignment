import type { MetadataRoute } from "next";
const SITE = "https://llm-judge-bias.vercel.app";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/cases", "/method"].map((p) => ({ url: `${SITE}${p}`, changeFrequency: "monthly" as const }));
}

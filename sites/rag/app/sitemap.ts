import type { MetadataRoute } from "next";
const SITE = "https://cost-efficient-rag.vercel.app";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/questions", "/method"].map((p) => ({ url: `${SITE}${p}`, changeFrequency: "monthly" as const }));
}

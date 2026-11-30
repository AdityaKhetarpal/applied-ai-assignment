import type { Metadata, Viewport } from "next";
import "@fontsource-variable/overpass";
import "@fontsource-variable/overpass-mono";
import "./globals.css";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { SpeedInsights } from "@vercel/speed-insights/next";

const SITE = "https://cost-efficient-rag.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  alternates: { canonical: "/" },
  twitter: { card: "summary_large_image" },
  authors: [{ name: "Aditya Khetarpal", url: "https://adityakhetarpal.vercel.app" }],
  creator: "Aditya Khetarpal",
  title: { default: "Cost-efficient RAG on self-hosted LanceDB · Aditya Khetarpal", template: "%s · Cost-efficient RAG" },
  description:
    "A RAG project by Aditya Khetarpal: a tool that answers questions about 20 AI documents with sources, using free LanceDB instead of a paid database. 23 of 25 answers right.",
  openGraph: { title: "Cost-efficient RAG on self-hosted LanceDB", description: "Answers with sources, without a paid database: 23 of 25 right, and what it costs next to Pinecone.", url: SITE, siteName: "Cost-efficient RAG", type: "website" },
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="sr-only z-50 rounded-full bg-foreground px-4 py-2 text-background focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
        <SpeedInsights />
      </body>
    </html>
  );
}

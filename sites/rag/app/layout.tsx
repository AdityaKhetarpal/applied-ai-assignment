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
  authors: [{ name: "Aditya Khetarpal", url: "https://www.linkedin.com/in/adityakhetarpal" }],
  title: { default: "Cost-efficient RAG: question answering on self-hosted LanceDB, measured", template: "%s · Cost-efficient RAG" },
  description:
    "A question-answering service over 20 public AI documents on an embedded LanceDB table instead of a managed vector database: retrieval, faithfulness, refusals, latency and monthly cost, each measured from code.",
  openGraph: { title: "Cost-efficient RAG", description: "Self-hosted LanceDB RAG: 23 of 25 answers right, every sentence cited, and what it costs against Pinecone.", url: SITE, siteName: "Cost-efficient RAG", type: "website" },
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

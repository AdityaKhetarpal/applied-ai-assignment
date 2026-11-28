import type { Metadata, Viewport } from "next";
import "@fontsource-variable/literata";
import "@fontsource-variable/schibsted-grotesk";
import "./globals.css";
import Nav from "@/components/Nav";
import Motion from "@/components/Motion";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { REPO } from "@/lib/data";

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

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#eef2f4" }, { media: "(prefers-color-scheme: dark)", color: "#10171c" }],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <Nav />
        <main id="main">{children}</main>
        <footer>
          <div className="wrap">
            <span>
              Problem 1 of an applied AI/ML take-home. Its companion,{" "}
              <a href="https://llm-judge-bias.vercel.app">the LLM-as-judge pipeline</a>, is a separate project.
            </span>
            <span>Corpus: 20 public documents pinned to commit SHAs, under their upstream licences (MIT, Apache-2.0, CC-BY-4.0 and others; listed on How it works).</span>
            <span>
              <a href={REPO}>Code, evaluation and every LLM call on GitHub</a>. Built by{" "}
              <a href="https://www.linkedin.com/in/adityakhetarpal">Aditya Khetarpal</a>
            </span>
          </div>
        </footer>
        <Motion />
        <SpeedInsights />
      </body>
    </html>
  );
}

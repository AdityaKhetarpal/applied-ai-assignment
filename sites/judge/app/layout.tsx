import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/atkinson-hyperlegible-next";
import "./globals.css";
import Nav from "@/components/Nav";
import Motion from "@/components/Motion";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { REPO } from "@/lib/data";

const SITE = "https://llm-judge-bias.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  alternates: { canonical: "/" },
  twitter: { card: "summary_large_image" },
  authors: [{ name: "Aditya Khetarpal", url: "https://www.linkedin.com/in/adityakhetarpal" }],
  title: { default: "LLM-as-judge, bias measured: position, length and self-preference before and after", template: "%s · LLM-as-judge, bias measured" },
  description:
    "An LLM-as-judge pipeline that grades a generator against an anchored rubric, judges every pair in both orders, and measures each known judge bias before and after the fix, with a 24-item gold set, test-retest and a prompt A/B.",
  openGraph: { title: "LLM-as-judge, bias measured", description: "Swapping the order changed a naive LLM judge's verdict on 15 of 30 pairs. What it took to fix that, measured.", url: SITE, siteName: "LLM-as-judge, bias measured", type: "website" },
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f5f4fa" }, { media: "(prefers-color-scheme: dark)", color: "#131424" }],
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
              Problem 2 of an applied AI/ML take-home. Its companion,{" "}
              <a href="https://cost-efficient-rag.vercel.app">the cost-efficient RAG service</a>, is a separate project.
            </span>
            <span>Models served by Groq: qwen/qwen3.8-27b generates, openai/gpt-oss-120b judges. Every call, prompt and raw response is in the repo&apos;s call log.</span>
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

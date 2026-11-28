import type { Metadata, Viewport } from "next";
import "@fontsource-variable/sora";
import "@fontsource/space-mono/400.css";
import "@fontsource/space-mono/700.css";
import "./globals.css";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { SpeedInsights } from "@vercel/speed-insights/next";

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

export const viewport: Viewport = { themeColor: "#e3e3df", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-foreground focus:px-4 focus:py-3 focus:text-background">Skip to content</a>
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
        <SpeedInsights />
      </body>
    </html>
  );
}

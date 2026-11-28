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
  authors: [{ name: "Aditya Khetarpal", url: "https://adityakhetarpal.vercel.app" }],
  creator: "Aditya Khetarpal",
  title: { default: "LLM-as-judge bias, measured and mitigated · Aditya Khetarpal", template: "%s · LLM-as-judge bias, measured" },
  description:
    "An LLM judge tested for its own biases: swapping the answer order flipped 15 of 30 verdicts. Both-order judging, a length rule and a reference fixed it.",
  openGraph: { title: "An LLM judge, tested for its own biases", description: "Swapping the order changed a naive LLM judge's verdict on 15 of 30 pairs. What it took to fix that, measured.", url: SITE, siteName: "LLM-as-judge bias, measured", type: "website" },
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

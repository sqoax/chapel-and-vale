import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geist = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const siteUrl = process.env.PUBLIC_SITE_URL || "http://localhost:3001";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Chapel & Vale | Concentrated Public Equity Research",
  description:
    "Independent investment research grounded in fundamental analysis, valuation discipline, and long-term ownership of public businesses.",
  icons: {
    icon: "/favicon.png",
    shortcut: "/favicon.png",
  },
  openGraph: {
    title: "Chapel & Vale",
    description: "Concentrated public equity research.",
    type: "website",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Chapel & Vale — Concentrated Public Equities" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Chapel & Vale",
    description: "Concentrated public equity research.",
    images: ["/og.png"],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={geist.variable}>{children}</body>
    </html>
  );
}

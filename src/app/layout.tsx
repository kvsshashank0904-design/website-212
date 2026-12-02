import type { Metadata, Viewport } from "next";
import { Instrument_Serif, Manrope } from "next/font/google";
import "./globals.css";

const display = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-instrument", display: "swap" });
const sans = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "BK's Kitchen — Family Restaurant, Mess & PG · Dharwad",
    template: "%s · BK's Kitchen Dharwad",
  },
  description:
    "BK's Kitchen & BK's Hotel, behind JSS College, Dharwad. Tiffin, lunch, snacks and dinner — South & North Indian dishes, BK's special donne biryanis, students' mess and PG for boys & girls. Since 1993.",
  openGraph: {
    type: "website",
    siteName: "BK's Kitchen",
    images: [{ url: "/brand/og-default.jpg", width: 1200, height: 630, alt: "BK's Kitchen logo" }],
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#fbf7f0",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={`${display.variable} ${sans.variable}`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}

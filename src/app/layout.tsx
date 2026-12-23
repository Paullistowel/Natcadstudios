import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter_Tight } from "next/font/google";
import "./globals.css";
import { GlassDefs } from "@/components/brand/glass";

/*
 * Type system
 *  - Inter Tight → display and interface (neo-grotesque; tight, neutral, architectural at large sizes)
 *  - Geist Mono  → part numbers, units, measurements, engineering data (tabular figures)
 * Exposed as CSS variables and mapped to Tailwind `font-display` / `font-sans` / `font-mono` in globals.css.
 */
const sans = Inter_Tight({ variable: "--font-sans-face", subsets: ["latin"], display: "swap" });
const mono = Geist_Mono({ variable: "--font-mono-face", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Natcadstudios — Engineered to perform. Designed to inspire.", template: "%s · Natcadstudios" },
  description:
    "Natcadstudios transforms engineering concepts into precision models, simulated systems, tested designs and validated solutions.",
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef1f4" },
    { media: "(prefers-color-scheme: dark)", color: "#0a1118" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-GB" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <GlassDefs />
        {children}
      </body>
    </html>
  );
}

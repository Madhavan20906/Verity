import type { Metadata, Viewport } from "next";
import { Fraunces, Source_Serif_4, Instrument_Sans, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

const display = Fraunces({
  subsets: ["latin"],
  display: "swap",
  axes: ["SOFT", "WONK", "opsz"],
  variable: "--font-display",
});
const serif = Source_Serif_4({ subsets: ["latin"], display: "swap", axes: ["opsz"], style: ["normal", "italic"], variable: "--font-serif" });
const ui = Instrument_Sans({ subsets: ["latin"], display: "swap", axes: ["wdth"], variable: "--font-ui" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], display: "swap", weight: ["400", "500"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "Verity — every citation, checked against the source",
  description:
    "Verity checks every citation in an essay or paper: does the source exist, are the details right, has it been retracted, and does it support the claim it’s cited for. Every Supported, Partly supported or Contradicted verdict comes with the quote behind it.",
  openGraph: {
    title: "Verity — every citation, checked against the source",
    description: "Citation verification for essays and papers. Every Supported, Partly supported or Contradicted verdict comes with the quote behind it.",
    type: "website",
  },
};

export const viewport: Viewport = { themeColor: "#F5F1E8" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${serif.variable} ${ui.variable} ${mono.variable}`}>
      <body className="min-h-screen">
        <a href="#main" className="sr-only-focusable fixed left-4 top-4 z-50 rounded bg-ink px-3 py-2 text-paper-raised">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}

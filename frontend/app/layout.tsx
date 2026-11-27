import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Verity — Citation Checker",
  description:
    "Verity checks every citation: does the source exist, are the details correct, has it been retracted, and does it actually support the claim? Every answer comes with evidence.",
  openGraph: {
    title: "Verity",
    description: "Every citation, checked against the source.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-paper text-ink">
        {children}
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Verity — Citation Verification",
  description:
    "Verity checks every citation in your essay: does the source exist, are the details accurate, has it been retracted, and does it actually support the claim you made? Every verdict comes with evidence.",
  openGraph: {
    title: "Verity — Every Citation, Checked Against the Source",
    description: "AI-powered citation verification for academic writing.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="scroll-smooth">
      <body className="min-h-screen bg-bg text-text-primary font-sans">
        {children}
      </body>
    </html>
  );
}

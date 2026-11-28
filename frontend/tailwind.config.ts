import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ["Space Grotesk", "system-ui", "sans-serif"],
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "Fira Code", "monospace"],
      },
      colors: {
        // Dark premium palette
        bg:          "#0A0E1E",
        surface:     "#131930",
        "surface-hi":"#1A223C",
        border:      "#283250",
        "border-hi": "#3C496E",
        // Brand
        indigo:      "#6366F1",
        "indigo-hi": "#7B7EF9",
        "indigo-dim":"#272958",
        // Text
        "text-primary": "#EFF1F7",
        "text-secondary":"#929FBC",
        "text-dim":    "#606E8C",
        // Verdict colours
        verified:    "#22C55E",
        "verified-dim":"#103620",
        partial:     "#F4B32A",
        "partial-dim":"#4D370F",
        contradicted:"#EF4444",
        "contradicted-dim":"#4D1414",
        "not-found": "#808CA2",
        "not-found-dim":"#222838",
        retracted:   "#FA741A",
        "retracted-dim":"#502208",
        mismatch:    "#9270FC",
        "mismatch-dim":"#271947",
      },
      animation: {
        "fade-in":   "fadeIn 200ms cubic-bezier(0.23, 1, 0.32, 1)",
        "slide-up":  "slideUp 280ms cubic-bezier(0.23, 1, 0.32, 1)",
        "pulse-slow":"pulse 3s ease-in-out infinite",
        "shimmer":   "shimmer 1.6s linear infinite",
      },
      keyframes: {
        fadeIn: {
          from: { opacity: "0", transform: "scale(0.97)" },
          to:   { opacity: "1", transform: "scale(1)" },
        },
        slideUp: {
          from: { opacity: "0", transform: "translateY(10px)" },
          to:   { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "0%":   { backgroundPosition: "-400px 0" },
          "100%": { backgroundPosition: "400px 0" },
        },
      },
      backgroundImage: {
        "shimmer": "linear-gradient(90deg, transparent 0%, rgba(99,102,241,0.08) 50%, transparent 100%)",
        "hero-glow": "radial-gradient(ellipse 60% 40% at 50% 0%, rgba(99,102,241,0.15) 0%, transparent 70%)",
      },
      boxShadow: {
        "indigo": "0 10px 40px -8px rgba(99,102,241,0.45)",
        "card":   "0 4px 24px -4px rgba(0,0,0,0.5)",
        "glow":   "0 0 24px 2px rgba(99,102,241,0.3)",
      },
      borderWidth: {
        DEFAULT: "1px",
        "0": "0",
        "2": "2px",
        "4": "4px",
      },
    },
  },
  safelist: [
    "border-l-verified", "border-l-partial", "border-l-contradicted",
    "border-l-not-found", "border-l-retracted", "border-l-mismatch", "border-l-border",
  ],
  plugins: [],
};

export default config;

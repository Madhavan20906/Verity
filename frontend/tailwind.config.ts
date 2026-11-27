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
        display: ["Fraunces", "Georgia", "serif"],
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "Fira Code", "monospace"],
      },
      colors: {
        // Academic editorial palette
        paper: "#faf9f7",
        ink: "#1a1917",
        "ink-muted": "#6b6860",
        accent: "#2e6b4f",        // editorial green
        // Verdict colors
        verified: "#16a34a",
        mismatch: "#d97706",
        "not-found": "#dc2626",
        retracted: "#7f1d1d",
        unsupported: "#ea580c",
        contradicted: "#c026d3",
        "no-access": "#6b7280",
        "needs-review": "#2563eb",
      },
      animation: {
        "fade-in": "fadeIn 200ms cubic-bezier(0.23, 1, 0.32, 1)",
        "slide-up": "slideUp 250ms cubic-bezier(0.23, 1, 0.32, 1)",
      },
      keyframes: {
        fadeIn: {
          from: { opacity: "0", transform: "scale(0.97)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        slideUp: {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;

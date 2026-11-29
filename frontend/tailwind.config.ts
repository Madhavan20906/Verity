import type { Config } from "tailwindcss";

// Every colour is a CSS variable (RGB triplet) defined in app/globals.css.
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    screens: { sm: "640px", md: "768px", lg: "1024px", xl: "1200px", "2xl": "1440px" },
    extend: {
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
        sans: ["var(--font-ui)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      fontSize: {
        // 1.25 scale: 12 · 13 · 15 · 18 · 22 · 28 · 35 · 44 · 56 · 72
        "2xs": ["0.6875rem", { lineHeight: "1rem" }],
        xs: ["0.75rem", { lineHeight: "1.1rem" }],
        sm: ["0.8125rem", { lineHeight: "1.25rem" }],
        base: ["0.9375rem", { lineHeight: "1.5rem" }],
        md: ["1.125rem", { lineHeight: "1.65" }],
        lg: ["1.375rem", { lineHeight: "1.35" }],
        xl: ["1.75rem", { lineHeight: "1.2" }],
        "2xl": ["2.1875rem", { lineHeight: "1.12" }],
        "3xl": ["2.75rem", { lineHeight: "1.06" }],
        "4xl": ["3.5rem", { lineHeight: "1.02" }],
        "5xl": ["4.5rem", { lineHeight: "1" }],
      },
      colors: {
        paper: { DEFAULT: token("paper"), raised: token("paper-raised"), sunk: token("paper-sunk") },
        ink: token("ink"),
        graphite: token("graphite"),
        pencil: token("pencil"),
        rule: { DEFAULT: token("rule"), strong: token("rule-strong") },
        accent: { DEFAULT: token("accent"), deep: token("accent-deep") },
        highlighter: token("highlighter"),
      },
      borderRadius: { DEFAULT: "2px", sheet: "4px" },
      boxShadow: { lift: "0 1px 0 rgb(var(--rule)), 0 8px 24px -12px rgb(28 27 24 / 0.18)" },
      maxWidth: { page: "1440px", measure: "66ch" },
      transitionTimingFunction: {
        enter: "cubic-bezier(0.2, 0.8, 0.2, 1)",
        exit: "cubic-bezier(0.4, 0, 1, 1)",
      },
    },
  },
  plugins: [],
};

export default config;

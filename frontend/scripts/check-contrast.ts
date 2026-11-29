// WCAG contrast check for every token pair the UI uses. Reads tokens from app/globals.css.
// Run: node scripts/check-contrast.ts   (Node ≥ 22.6 strips the types natively)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const css = readFileSync(fileURLToPath(new URL("../app/globals.css", import.meta.url)), "utf8");
const root = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
const tokens: Record<string, number[]> = {};
for (const m of root.matchAll(/--([\w-]+):\s*(\d+)\s+(\d+)\s+(\d+);/g)) tokens[m[1]] = [+m[2], +m[3], +m[4]];

const lum = ([r, g, b]: number[]) => {
  const c = [r, g, b].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export const ratio = (a: number[], b: number[]) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// [foreground, background, minimum]. 4.5 = body text; 3 = large text, UI marks and borders.
const verdicts = ["v-verified", "v-mismatch", "v-notfound", "v-retracted", "v-supported", "v-partial", "v-unsupported", "v-contradicted", "v-muted", "v-review"];
const pairs: [string, string, number][] = [
  ...["ink", "graphite", "accent"].flatMap((fg) => ["paper", "paper-raised", "paper-sunk"].map((bg) => [fg, bg, 4.5] as [string, string, number])),
  ["pencil", "paper-raised", 3],
  ["paper-raised", "accent", 4.5],
  ["paper-raised", "accent-deep", 4.5],
  ["paper-raised", "v-retracted", 4.5],
  ["paper-raised", "ink", 4.5],
  ...verdicts.flatMap((v) => [[v, "paper-raised", 4.5], [v, "paper", 4.5], [v, "paper-sunk", 4.5]] as [string, string, number][]),
];

let failed = 0;
for (const [fg, bg, min] of pairs) {
  if (!tokens[fg] || !tokens[bg]) { console.error(`missing token: ${tokens[fg] ? bg : fg}`); failed++; continue; }
  const r = ratio(tokens[fg], tokens[bg]);
  const ok = r >= min;
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${r.toFixed(2).padStart(5)}  ≥${min}  ${fg} on ${bg}`);
}
console.assert(ratio([0, 0, 0], [255, 255, 255]) > 20.9, "ratio self-check");
if (failed) { console.error(`\n${failed} pair(s) below the minimum`); process.exit(1); }
console.log(`\nAll ${pairs.length} pairs pass.`);

// Splits essay text into paragraphs, and paragraphs into plain and claim segments. Pure; no runtime imports.
export interface Span { id: string; start: number; end: number }
export interface Segment { text: string; claimId: string | null; start: number }
export interface Paragraph { start: number; segments: Segment[] }

export function toParagraphs(text: string, spans: Span[]): Paragraph[] {
  // Overlapping spans can't both be underlined inline; keep the earlier one.
  const sorted = spans.filter((s) => s.end > s.start).sort((a, b) => a.start - b.start || b.end - a.end);
  const clean: Span[] = [];
  let lastEnd = -1;
  for (const s of sorted) if (s.start >= lastEnd) { clean.push(s); lastEnd = s.end; }

  const bounds: [number, number][] = [];
  const re = /\n\s*\n/g;
  let from = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) { bounds.push([from, m.index]); from = m.index + m[0].length; }
  bounds.push([from, text.length]);

  const out: Paragraph[] = [];
  for (const [a, b] of bounds) {
    if (!text.slice(a, b).trim()) continue;
    const segments: Segment[] = [];
    let cur = a;
    for (const s of clean) {
      if (s.end <= a || s.start >= b) continue;
      const ss = Math.max(s.start, a);
      const se = Math.min(s.end, b);
      if (ss > cur) segments.push({ text: text.slice(cur, ss), claimId: null, start: cur });
      segments.push({ text: text.slice(ss, se), claimId: s.id, start: ss });
      cur = se;
    }
    if (cur < b) segments.push({ text: text.slice(cur, b), claimId: null, start: cur });
    out.push({ start: a, segments });
  }
  return out;
}

/** Use the span's offsets when they match its text; otherwise find the text; otherwise drop it. */
export function locate(text: string, claim: { start: number; end: number; text: string }): { start: number; end: number } | null {
  if (text.slice(claim.start, claim.end) === claim.text) return { start: claim.start, end: claim.end };
  const at = claim.text ? text.indexOf(claim.text) : -1;
  return at >= 0 ? { start: at, end: at + claim.text.length } : null;
}

// Self-check for lib/segments.ts. Run: node scripts/test-segments.ts
import assert from "node:assert/strict";
import { locate, toParagraphs } from "../lib/segments.ts";
import { VERDICTS, describeVerdict } from "../lib/verdicts.ts";

const text = "Title\n\nOne claim here (A, 2020). Plain.\n\nSecond para cites B.";
const c1 = { id: "c1", start: text.indexOf("One"), end: text.indexOf(" Plain") };
const c2 = { id: "c2", start: text.indexOf("cites"), end: text.length };
const overlap = { id: "c3", start: c1.start + 2, end: c1.end + 3 };

const paras = toParagraphs(text, [c2, overlap, c1]);
assert.equal(paras.length, 3);
assert.deepEqual(paras[1].segments.map((s) => s.claimId), ["c1", null]);
assert.equal(paras[1].segments[0].text, "One claim here (A, 2020).");
assert.deepEqual(paras[2].segments.map((s) => s.claimId), [null, "c2"]);
// Every character survives segmentation.
assert.equal(paras.map((p) => p.segments.map((s) => s.text).join("")).join("|"), "Title|One claim here (A, 2020). Plain.|Second para cites B.");

assert.deepEqual(locate(text, { start: 0, end: 5, text: "Title" }), { start: 0, end: 5 });
assert.deepEqual(locate(text, { start: 99, end: 104, text: "Plain" }), { start: text.indexOf("Plain"), end: text.indexOf("Plain") + 5 });
assert.equal(locate(text, { start: 0, end: 3, text: "absent" }), null);

// "Not found" never credits an index that was down.
assert.equal(describeVerdict("NOT_FOUND", []), VERDICTS.NOT_FOUND.description);
assert.equal(describeVerdict("NOT_FOUND", ["Semantic Scholar"]), "Not found in Crossref or OpenAlex. Semantic Scholar was unavailable for part of this check.");
assert.equal(describeVerdict("NOT_FOUND", ["OpenAlex", "Gemini"]), "Not found in Crossref or Semantic Scholar. OpenAlex was unavailable for part of this check.");
assert.match(describeVerdict("NOT_FOUND", ["OpenAlex", "Semantic Scholar"]), /^Not found in Crossref and at least one other index\./);
assert.equal(describeVerdict("VERIFIED", ["Semantic Scholar"]), VERDICTS.VERIFIED.description);
console.log("segments and verdict copy: ok");

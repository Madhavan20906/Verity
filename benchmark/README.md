# Verity Benchmark

Construction details and reproducibility notes.

## Dataset composition (target ≈ 165 items)

| Class | n | Construction method |
|---|---|---|
| Real + supported | 40 | Real OpenAlex papers across 8 fields; LLM writes faithful claim from abstract; human spot-checked |
| Real + unsupported | 30 | Claim from paper A, reference to paper B in the same field |
| Real + contradicted | 15 | LLM negates or reverses a faithful claim; human-checked |
| Fabricated | 30 | LLM-generated references; manually confirmed as not found in Crossref/OpenAlex/S2/Google Scholar |
| Metadata corrupted | 25 | Real refs with perturbed year/author/venue/DOI |
| Retracted | 15 | Real retracted papers from Crossref/Retraction Watch data |
| Grey literature | 10 | Real books/reports/websites → expected UNVERIFIABLE_TYPE |

## Splits

- **Dev split (40%)**: used only for threshold tuning (§7.5 of spec)
- **Test split (60%)**: used only for reported numbers; never touched during development

## Schema (`citations.jsonl`)

```json
{
  "id": "bench_001",
  "claim": "...",
  "reference_raw": "...",
  "label_source": "VERIFIED",
  "label_support": "SUPPORTED",
  "provenance": "openalex:W2963403868",
  "split": "test"
}
```

## Disclosure

Some labels are semi-synthetic (LLM-generated claims, manually verified). The fabricated class was confirmed by exhaustive index search. Construction script: `backend/scripts/build_benchmark.py`.

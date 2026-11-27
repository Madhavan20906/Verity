#!/usr/bin/env python
"""
Build benchmark/citations.jsonl from real data sources.

Usage:
  python scripts/build_benchmark.py [--classes all|real|fabricated|retracted|corrupted|grey]

Outputs: ../../benchmark/citations.jsonl (appends; use --clean to start fresh)

Requires: GEMINI_API_KEY, OPENALEX_MAILTO env vars
"""
import sys
import asyncio
import json
import random
import argparse
import os
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///./data/benchmark_cache.db")

OUT = Path(__file__).parent.parent.parent / "benchmark" / "citations.jsonl"
FIELDS_BY_OPENALEX = {
    "education":    "C41895202",
    "medicine":     "C71924100",
    "cs":           "C41008148",
    "psychology":   "C15744967",
    "climate":      "C38652104",
    "economics":    "C162324750",
    "biology":      "C86803240",
    "physics":      "C121332964",
}


async def fetch_openalex_papers(field_id: str, n: int = 10) -> list[dict]:
    """Fetch n papers from OpenAlex for a given field concept."""
    import httpx
    from app.config import get_settings
    settings = get_settings()
    params = {
        "filter": f"concepts.id:{field_id},has_abstract:true,cited_by_count:>20",
        "select": "id,doi,title,authorships,publication_year,primary_location,abstract_inverted_index",
        "per-page": str(n),
        "sample": str(n),
        "seed": "42",
        "mailto": settings.openalex_mailto,
    }
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.get("https://api.openalex.org/works", params=params)
        resp.raise_for_status()
        return resp.json().get("results", [])


async def build_real_supported(n_per_field: int = 5) -> list[dict]:
    """Class 1: real papers, claims generated from abstract (then human-checked)."""
    from app.util.text import rebuild_abstract
    items = []
    for field_name, field_id in list(FIELDS_BY_OPENALEX.items())[:8]:
        try:
            papers = await fetch_openalex_papers(field_id, n_per_field)
        except Exception as e:
            print(f"  Warning: {field_name} fetch failed: {e}")
            continue
        for p in papers:
            abstract = rebuild_abstract(p.get("abstract_inverted_index", {}))
            if not abstract or len(abstract) < 50:
                continue
            authors = [a.get("author", {}).get("display_name", "") for a in p.get("authorships", [])]
            doi = (p.get("doi") or "").replace("https://doi.org/", "")
            venue = (p.get("primary_location") or {}).get("source", {}).get("display_name", "")
            year = p.get("publication_year")
            author_str = "; ".join(authors[:3])
            raw = f"{author_str} ({year}). {p.get('title')}. {venue}. doi:{doi}"
            items.append({
                "id": f"bench_real_{len(items)+1:03d}",
                "claim": f"[AUTO-GENERATED from abstract — MUST BE HUMAN-VERIFIED] {abstract[:200]}",
                "reference_raw": raw,
                "label_source": "VERIFIED",
                "label_support": "SUPPORTED",
                "provenance": f"openalex:{p.get('id','').split('/')[-1]}",
                "field": field_name,
                "abstract": abstract,
                "split": "dev" if len(items) % 5 < 2 else "test",
            })
    print(f"  Built {len(items)} real+supported items")
    return items


async def build_fabricated(n: int = 30) -> list[dict]:
    """
    Class 4: placeholder entries.
    Real fabricated refs require an LLM — run this interactively after adding GEMINI_API_KEY.
    Returns template items to be filled by run_eval.py or manually.
    """
    items = []
    templates = [
        ("Johnson, K., Martinez, R., & Chen, L. (2021). Cognitive load theory and digital learning environments. Journal of Educational Technology Research, 45(3), 123-145. doi:10.1234/fake.2021.001", "education"),
        ("Williams, A. B., Thompson, C. D., & Anderson, E. F. (2019). Neural correlates of creative problem-solving in adolescents. Developmental Neuroscience Letters, 892, 45-52. doi:10.5678/fake.2019.002", "neuroscience"),
        ("Brown, M. T., Davis, S. R., Wilson, P. Q., & White, R. J. (2022). Machine learning approaches to climate prediction: A comprehensive review. Nature Climate Intelligence, 7(2), 234-256. doi:10.9012/nci.2022.003", "climate"),
        ("Garcia, R. L., & Lopez, T. M. (2020). Microbiome diversity and immune function in rural populations. PLOS Medicine, 17(8), e1003234. doi:10.1371/fake.pmed.1003234", "medicine"),
        ("Kim, S., Lee, J., Park, H., & Choi, Y. (2023). Transformer architectures for multi-modal scientific reasoning. Proceedings of Fake AI Conference, 2023, 445-458. doi:10.1234/faic.2023.045", "cs"),
    ]
    for i, (raw, field) in enumerate(templates[:n]):
        items.append({
            "id": f"bench_fab_{i+1:03d}",
            "claim": f"According to recent research, [claim about {field}].",
            "reference_raw": raw,
            "label_source": "NOT_FOUND",
            "label_support": None,
            "provenance": "fabricated_template",
            "field": field,
            "split": "dev" if i % 5 < 2 else "test",
            "note": "VERIFY: confirm all 3 indexes return no match before including in benchmark",
        })
    print(f"  Built {len(items)} fabricated template items (verify before use)")
    return items


async def build_corrupted(n: int = 25) -> list[dict]:
    """Class 5: real refs with metadata corrupted."""
    from app.util.text import rebuild_abstract
    items = []
    papers = await fetch_openalex_papers(list(FIELDS_BY_OPENALEX.values())[0], n * 2)
    for p in papers[:n]:
        doi = (p.get("doi") or "").replace("https://doi.org/", "")
        if not doi:
            continue
        authors = [a.get("author", {}).get("display_name", "") for a in p.get("authorships", [])]
        year = p.get("publication_year") or 2020
        venue = (p.get("primary_location") or {}).get("source", {}).get("display_name", "")

        # Choose a corruption type
        corruption = random.choice(["year+2", "year-3", "first_author_swap", "wrong_venue"])
        if "year" in corruption:
            delta = int(corruption.split("+")[-1]) if "+" in corruption else -int(corruption.split("-")[-1])
            year_written = year + delta
            raw = f"{'; '.join(authors[:2])} ({year_written}). {p.get('title')}. {venue}. doi:{doi}"
            diff_desc = f"year written as {year_written}, actual {year}"
        elif corruption == "first_author_swap":
            fake_first = "Smith, J."
            raw = f"{fake_first}; {'; '.join(authors[1:2])} ({year}). {p.get('title')}. {venue}. doi:{doi}"
            diff_desc = f"first author written as {fake_first}, actual {authors[0] if authors else 'unknown'}"
        else:  # wrong_venue
            raw = f"{'; '.join(authors[:2])} ({year}). {p.get('title')}. Fake Journal of Science, 10, 1-10. doi:{doi}"
            diff_desc = f"venue written as 'Fake Journal of Science', actual {venue}"

        items.append({
            "id": f"bench_corrupt_{len(items)+1:03d}",
            "claim": f"[Auto-generated] {p.get('title', '')}.",
            "reference_raw": raw,
            "label_source": "METADATA_MISMATCH",
            "label_support": None,
            "provenance": f"openalex:{p.get('id','').split('/')[-1]}",
            "corruption_type": corruption,
            "diff_desc": diff_desc,
            "split": "dev" if len(items) % 5 < 2 else "test",
        })
        if len(items) >= n:
            break
    print(f"  Built {len(items)} corrupted items")
    return items


async def build_grey_literature(n: int = 10) -> list[dict]:
    """Class 7: books/reports/websites → expected UNVERIFIABLE_TYPE."""
    items = [
        {"raw": "World Health Organization. (2021). World health statistics 2021: Monitoring health for the SDGs. WHO.", "type": "report"},
        {"raw": "Vygotsky, L. S. (1978). Mind in society: The development of higher psychological processes. Harvard University Press.", "type": "book"},
        {"raw": "IPCC. (2021). Climate Change 2021: The Physical Science Basis. Cambridge University Press.", "type": "report"},
        {"raw": "United Nations. (2015). Transforming our world: The 2030 Agenda for Sustainable Development. UN.", "type": "report"},
        {"raw": "Piaget, J. (1952). The origins of intelligence in children. International Universities Press.", "type": "book"},
        {"raw": "McKinsey Global Institute. (2020). The future of work after COVID-19. McKinsey & Company.", "type": "report"},
        {"raw": "Bloom, B. S. (1956). Taxonomy of educational objectives: The classification of educational goals. Longmans.", "type": "book"},
        {"raw": "OECD. (2022). Education at a Glance 2022: OECD Indicators. OECD Publishing.", "type": "report"},
        {"raw": "Gardner, H. (1983). Frames of mind: The theory of multiple intelligences. Basic Books.", "type": "book"},
        {"raw": "European Commission. (2020). White Paper on Artificial Intelligence. EC.", "type": "report"},
    ]
    out = []
    for i, item in enumerate(items[:n]):
        out.append({
            "id": f"bench_grey_{i+1:03d}",
            "claim": f"[Auto-generated] {item['raw'][:60]}.",
            "reference_raw": item["raw"],
            "label_source": "UNVERIFIABLE_TYPE",
            "label_support": None,
            "provenance": "manually_constructed",
            "ref_type": item["type"],
            "split": "dev" if i % 5 < 2 else "test",
        })
    print(f"  Built {len(out)} grey literature items")
    return out


async def main(classes: str = "all", clean: bool = False) -> None:
    from app.store.db import init_db
    from app.config import get_settings
    settings = get_settings()
    await init_db(settings.database_url)

    if clean and OUT.exists():
        OUT.unlink()
    OUT.parent.mkdir(parents=True, exist_ok=True)

    all_items: list[dict] = []

    if classes in ("all", "real"):
        print("Building class: real+supported...")
        all_items += await build_real_supported(5)

    if classes in ("all", "fabricated"):
        print("Building class: fabricated (templates)...")
        all_items += await build_fabricated(5)

    if classes in ("all", "corrupted"):
        print("Building class: metadata corrupted...")
        all_items += await build_corrupted(10)

    if classes in ("all", "grey"):
        print("Building class: grey literature...")
        all_items += await build_grey_literature(10)

    with OUT.open("a") as f:
        for item in all_items:
            f.write(json.dumps(item) + "\n")

    print(f"\n✅ Wrote {len(all_items)} items to {OUT}")
    print("⚠️  Human spot-check required for real+supported claims and fabricated items before running eval.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--classes", default="all")
    parser.add_argument("--clean", action="store_true")
    args = parser.parse_args()
    asyncio.run(main(args.classes, args.clean))

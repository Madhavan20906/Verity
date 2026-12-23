"""Aggregate per-citation results into a job summary (§7.9)."""
from ..models.schemas import CitationResult, JobSummary
from ..models.verdicts import SourceVerdict, SupportVerdict

_SEVERITY = {
    SourceVerdict.NOT_FOUND: 1,
    SourceVerdict.RETRACTED: 1,
    SupportVerdict.CONTRADICTED: 2,
    SourceVerdict.METADATA_MISMATCH: 3,
    SupportVerdict.UNSUPPORTED: 4,
    SupportVerdict.PARTIAL: 5,
    SupportVerdict.NEEDS_REVIEW: 6,
    SourceVerdict.COULD_NOT_CHECK: 6,
    SupportVerdict.NO_ACCESS: 7,
    SourceVerdict.UNVERIFIABLE_TYPE: 8,
    SourceVerdict.VERIFIED: 9,
    SupportVerdict.SUPPORTED: 9,
}


def build_summary(results: list[CitationResult]) -> JobSummary:
    s = JobSummary(total=len(results))
    for r in results:
        sv = r.source_verdict
        if sv == SourceVerdict.VERIFIED:
            s.verified += 1
        elif sv == SourceVerdict.METADATA_MISMATCH:
            s.metadata_mismatch += 1
        elif sv == SourceVerdict.NOT_FOUND:
            s.not_found += 1
        elif sv == SourceVerdict.RETRACTED:
            s.retracted += 1
        elif sv == SourceVerdict.UNVERIFIABLE_TYPE:
            s.unverifiable += 1
        elif sv == SourceVerdict.COULD_NOT_CHECK:
            s.could_not_check += 1

        for sup in r.support:
            if sup.verdict == SupportVerdict.SUPPORTED:
                s.supported += 1
            elif sup.verdict == SupportVerdict.PARTIAL:
                s.partial += 1
            elif sup.verdict == SupportVerdict.UNSUPPORTED:
                s.unsupported += 1
            elif sup.verdict == SupportVerdict.CONTRADICTED:
                s.contradicted += 1
            elif sup.verdict == SupportVerdict.NO_ACCESS:
                s.no_access += 1
            elif sup.verdict == SupportVerdict.NEEDS_REVIEW:
                s.needs_review += 1
    return s


def sort_by_severity(results: list[CitationResult]) -> list[CitationResult]:
    def severity(r: CitationResult) -> int:
        sv = _SEVERITY.get(r.source_verdict, 10)
        supp_sev = min((_SEVERITY.get(s.verdict, 10) for s in r.support), default=10)
        return min(sv, supp_sev)
    return sorted(results, key=severity)

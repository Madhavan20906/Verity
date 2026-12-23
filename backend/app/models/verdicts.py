from enum import StrEnum


class SourceVerdict(StrEnum):
    VERIFIED = "VERIFIED"
    METADATA_MISMATCH = "METADATA_MISMATCH"
    NOT_FOUND = "NOT_FOUND"
    RETRACTED = "RETRACTED"
    UNVERIFIABLE_TYPE = "UNVERIFIABLE_TYPE"
    COULD_NOT_CHECK = "COULD_NOT_CHECK"


class SupportVerdict(StrEnum):
    SUPPORTED = "SUPPORTED"
    PARTIAL = "PARTIAL"
    UNSUPPORTED = "UNSUPPORTED"
    CONTRADICTED = "CONTRADICTED"
    NO_ACCESS = "NO_ACCESS"
    NEEDS_REVIEW = "NEEDS_REVIEW"


class Confidence(StrEnum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class EvidenceBasis(StrEnum):
    FULL_TEXT = "full_text"
    ABSTRACT_ONLY = "abstract_only"
    METADATA_ONLY = "metadata_only"


# UI display config — single source of truth for frontend via /api/verdicts
VERDICT_UI = {
    SourceVerdict.VERIFIED: {
        "label": "Source verified",
        "color": "#16a34a",
        "icon": "check-circle",
        "severity": 0,
    },
    SourceVerdict.METADATA_MISMATCH: {
        "label": "Details don't match",
        "color": "#d97706",
        "icon": "alert-triangle",
        "severity": 2,
    },
    SourceVerdict.NOT_FOUND: {
        "label": "Not found in the indexes",
        "color": "#dc2626",
        "icon": "x-circle",
        "severity": 1,
    },
    SourceVerdict.RETRACTED: {
        "label": "Retracted",
        "color": "#7f1d1d",
        "icon": "ban",
        "severity": 0,
    },
    SourceVerdict.UNVERIFIABLE_TYPE: {
        "label": "Can't verify (not indexed)",
        "color": "#6b7280",
        "icon": "help-circle",
        "severity": 5,
    },
    SourceVerdict.COULD_NOT_CHECK: {
        "label": "Couldn't check (service unavailable)",
        "color": "#2563eb",
        "icon": "refresh",
        "severity": 4,
    },
    SupportVerdict.SUPPORTED: {
        "label": "Supports the claim",
        "color": "#16a34a",
        "icon": "check",
        "severity": 0,
    },
    SupportVerdict.PARTIAL: {
        "label": "Partly supports",
        "color": "#f59e0b",
        "icon": "minus-circle",
        "severity": 4,
    },
    SupportVerdict.UNSUPPORTED: {
        "label": "Doesn't support the claim",
        "color": "#ea580c",
        "icon": "x",
        "severity": 3,
    },
    SupportVerdict.CONTRADICTED: {
        "label": "Contradicts the claim",
        "color": "#c026d3",
        "icon": "arrow-left-right",
        "severity": 2,
    },
    SupportVerdict.NO_ACCESS: {
        "label": "Can't check: no accessible text",
        "color": "#6b7280",
        "icon": "lock",
        "severity": 5,
    },
    SupportVerdict.NEEDS_REVIEW: {
        "label": "Needs human review",
        "color": "#2563eb",
        "icon": "eye",
        "severity": 4,
    },
}

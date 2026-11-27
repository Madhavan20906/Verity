"""Phase 0 smoke tests — verify the schema and verdict enums import and are consistent."""
import pytest
from app.models.verdicts import SourceVerdict, SupportVerdict, VERDICT_UI
from app.models.schemas import ParsedReference, Job


def test_all_source_verdicts_have_ui():
    for v in SourceVerdict:
        assert v in VERDICT_UI, f"Missing UI config for {v}"


def test_all_support_verdicts_have_ui():
    for v in SupportVerdict:
        assert v in VERDICT_UI, f"Missing UI config for {v}"


def test_verdict_ui_has_required_keys():
    for v, cfg in VERDICT_UI.items():
        assert "label" in cfg
        assert "color" in cfg
        assert "icon" in cfg
        assert "severity" in cfg


def test_parsed_reference_defaults():
    ref = ParsedReference(ref_id="R1", raw="Smith, J. (2020). Some title.")
    assert ref.authors == []
    assert ref.ref_type == "other"
    assert ref.parse_confidence == 1.0


def test_job_summary_defaults():
    from app.models.schemas import JobSummary
    s = JobSummary()
    assert s.total == 0
    assert s.verified == 0

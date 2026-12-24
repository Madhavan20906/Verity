"""The frontend ships copies of the saved sample runs (frontend/public/samples) so samples open while the
API sleeps. They must match the backend's recordings; after re-recording, copy them across:
cp backend/samples/recorded/*.json frontend/public/samples/"""
import json
from pathlib import Path

import pytest

from app.api.routes_jobs import _SAMPLES

ROOT = Path(__file__).resolve().parents[3]
RECORDED = ROOT / "backend" / "samples" / "recorded"
BUNDLED = ROOT / "frontend" / "public" / "samples"


@pytest.mark.parametrize("name", sorted(p.name for p in RECORDED.glob("*.json")))
def test_bundled_recording_matches_the_backend(name):
    assert json.loads((BUNDLED / name).read_text(encoding="utf-8")) == json.loads((RECORDED / name).read_text(encoding="utf-8"))


def test_bundled_sample_list_matches_the_backend():
    listed = json.loads((BUNDLED / "index.json").read_text(encoding="utf-8"))
    assert listed == [{"n": s["n"], "label": s["label"], "topic": s["topic"]} for s in _SAMPLES]

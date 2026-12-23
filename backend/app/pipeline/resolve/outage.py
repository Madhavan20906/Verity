"""Records which outside services failed during a check, so an outage is never reported as "no such paper"."""
from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar

# Child tasks copy the context but share the set object, so failures inside gather() are seen by the caller.
_failed: ContextVar[set[str] | None] = ContextVar("failed_services", default=None)


@contextmanager
def track() -> Iterator[set[str]]:
    """Collect failures raised inside the block. An outer block also sees them."""
    outer = _failed.get()
    inner: set[str] = set()
    token = _failed.set(inner)
    try:
        yield inner
    finally:
        _failed.reset(token)
        if outer is not None:
            outer |= inner


def report(service: str, error: Exception | None = None) -> None:
    status = getattr(getattr(error, "response", None), "status_code", None)
    if status == 400:
        return  # the index answered: a malformed DOI in the essay is not an outage
    failed = _failed.get()
    if failed is not None:
        failed.add(service)

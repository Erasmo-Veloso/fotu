"""Small health contract used by local checks and future worker orchestration."""

from dataclasses import dataclass


@dataclass(frozen=True)
class WorkerHealth:
    """Current availability state of the worker process."""

    service: str
    status: str
    version: str


def get_health() -> WorkerHealth:
    """Return process health without connecting to external services yet."""

    return WorkerHealth(service="fotu-worker", status="ok", version="0.1.0")

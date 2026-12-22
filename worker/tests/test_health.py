from fotu_worker.health import get_health


def test_worker_health_is_available() -> None:
    health = get_health()

    assert health.service == "fotu-worker"
    assert health.status == "ok"

import base64
import http.client
import json
import threading

import pytest

from fotu_worker.search_server import (
    DEFAULT_MAX_CONCURRENCY,
    BoundedThreadingHTTPServer,
    configured_max_concurrency,
    make_handler,
)


class BlockingProvider:
    name = "fixture"
    model_version = "fixture-v1"
    model_metadata = "{}"

    def __init__(self):
        self.started = threading.Event()
        self.release = threading.Event()
        self.calls = 0

    def embed(self, image):
        self.calls += 1
        self.started.set()
        assert self.release.wait(timeout=3)
        return ()


class EmptyStore:
    def event_embeddings(self, event_id):
        return ()


def test_saturated_server_rejects_before_body_decode_and_provider_work():
    provider = BlockingProvider()
    server = BoundedThreadingHTTPServer(
        ("127.0.0.1", 0), make_handler(provider, EmptyStore(), "test-token"), 1
    )
    serving = threading.Thread(target=server.serve_forever, daemon=True)
    serving.start()
    first_response = []

    def first_search():
        connection = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=4)
        connection.request(
            "POST",
            "/v1/search",
            json.dumps(
                {
                    "event_id": "event-a",
                    "image_base64": base64.b64encode(b"image").decode(),
                    "threshold": 0.8,
                }
            ),
            {"Authorization": "Bearer test-token", "Content-Type": "application/json"},
        )
        response = connection.getresponse()
        first_response.append(response.status)
        response.read()
        connection.close()

    search_thread = threading.Thread(target=first_search)
    try:
        search_thread.start()
        assert provider.started.wait(timeout=2)
        connection = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=2)
        connection.request(
            "POST",
            "/v1/search",
            "this body is intentionally invalid JSON and must not be read",
            {"Authorization": "Bearer test-token", "Content-Type": "application/json"},
        )
        overloaded = connection.getresponse()
        assert overloaded.status == 503
        assert overloaded.getheader("Retry-After") == "1"
        overloaded.read()
        connection.close()
        assert provider.calls == 1
    finally:
        provider.release.set()
        search_thread.join(timeout=3)
        server.shutdown()
        server.server_close()
        serving.join(timeout=3)
    assert first_response == [200]


def test_concurrency_limit_has_safe_default_and_rejects_unsafe_values():
    assert configured_max_concurrency(None) == DEFAULT_MAX_CONCURRENCY
    assert configured_max_concurrency("4") == 4
    for value in ("0", "17", "many"):
        with pytest.raises(RuntimeError):
            configured_max_concurrency(value)

"""Private HTTP adapter used by the web API for synchronous selfie search."""

from __future__ import annotations

import base64
import hmac
import json
import os
import socket
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

from .faces import FaceProvider
from .search import search_event

DEFAULT_MAX_CONCURRENCY = 2
MAX_CONCURRENCY_LIMIT = 16


def configured_max_concurrency(value: str | None = None) -> int:
    raw = value if value is not None else os.getenv("FOTU_FACE_SEARCH_MAX_CONCURRENCY")
    if raw is None:
        return DEFAULT_MAX_CONCURRENCY
    try:
        limit = int(raw)
    except ValueError as exc:
        message = "FOTU_FACE_SEARCH_MAX_CONCURRENCY must be an integer from 1 to 16"
        raise RuntimeError(message) from exc
    if not 1 <= limit <= MAX_CONCURRENCY_LIMIT:
        raise RuntimeError("FOTU_FACE_SEARCH_MAX_CONCURRENCY must be an integer from 1 to 16")
    return limit


class BoundedThreadingHTTPServer(ThreadingHTTPServer):
    """Admit a fixed number of request threads and reject overload immediately."""

    daemon_threads = True

    def __init__(self, address, handler, max_concurrency: int):
        if not 1 <= max_concurrency <= MAX_CONCURRENCY_LIMIT:
            raise ValueError(f"max_concurrency must be from 1 to {MAX_CONCURRENCY_LIMIT}")
        self._request_slots = threading.BoundedSemaphore(max_concurrency)
        super().__init__(address, handler)

    def process_request(self, request, client_address):
        if not self._request_slots.acquire(blocking=False):
            try:
                request.sendall(
                    b"HTTP/1.1 503 Service Unavailable\r\n"
                    b"Retry-After: 1\r\nConnection: close\r\nContent-Length: 0\r\n\r\n"
                )
                # On Windows, closing with unread request bytes can reset the connection
                # before the client receives the 503. Drain a bounded amount without parsing.
                request.shutdown(socket.SHUT_WR)
                request.settimeout(0.02)
                remaining = 64 * 1024
                try:
                    while remaining:
                        chunk = request.recv(min(remaining, 8192))
                        if not chunk:
                            break
                        remaining -= len(chunk)
                except (TimeoutError, OSError):
                    pass
            finally:
                self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except Exception:
            self._request_slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self._request_slots.release()


def make_handler(provider: FaceProvider, store: Any, token: str):
    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):  # noqa: N802
            if self.path != "/v1/search":
                self.send_error(404)
                return
            supplied = self.headers.get("Authorization", "").removeprefix("Bearer ")
            if not hmac.compare_digest(supplied, token):
                self.send_error(401)
                return
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
                if content_length < 1 or content_length > 15 * 1024 * 1024:
                    raise ValueError("Invalid request size")
                body = json.loads(self.rfile.read(content_length))
                event_id = str(body["event_id"])
                threshold = float(body["threshold"])
                selfie = base64.b64decode(body["image_base64"], validate=True)
                if len(selfie) > 10 * 1024 * 1024:
                    raise ValueError("Selfie too large")
                result = search_event(event_id, selfie, provider, store, threshold)
                payload = json.dumps(
                    {
                        "status": result.status,
                        "results": [{"asset_id": asset} for asset in result.asset_ids],
                    }
                ).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
            except (KeyError, TypeError, ValueError, json.JSONDecodeError):
                self.send_error(400)

        def log_message(self, format: str, *args: Any) -> None:
            return  # Do not log request content, tokens, or biometric identifiers.

    return Handler


def serve(provider: FaceProvider, store: Any) -> None:
    token = os.getenv("FOTU_FACE_SEARCH_TOKEN", "")
    if len(token) < 32:
        raise RuntimeError("FOTU_FACE_SEARCH_TOKEN must contain at least 32 characters")
    address = (
        os.getenv("FOTU_FACE_SEARCH_HOST", "0.0.0.0"),
        int(os.getenv("FOTU_FACE_SEARCH_PORT", "8081")),
    )
    server = BoundedThreadingHTTPServer(
        address,
        make_handler(provider, store, token),
        configured_max_concurrency(),
    )
    server.serve_forever()

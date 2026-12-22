"""Private HTTP adapter used by the web API for synchronous selfie search."""

from __future__ import annotations

import base64
import hmac
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

from .faces import FaceProvider
from .search import search_event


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
    server = ThreadingHTTPServer(address, make_handler(provider, store, token))
    server.serve_forever()

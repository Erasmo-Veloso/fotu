"""Versioned cross-service job contract and validation."""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime
from typing import Any

JOB_CONTRACT_VERSION = "1.0.0"
_OPAQUE_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$")


@dataclass(frozen=True)
class FaceIndexPayloadV1:
    asset_id: str
    group_ids: tuple[str, ...] | None


@dataclass(frozen=True)
class FaceIndexJobV1:
    contract_version: str
    id: str
    type: str
    event_id: str
    created_at: str
    payload: FaceIndexPayloadV1


@dataclass(frozen=True)
class JobErrorV1:
    error_class: str
    code: str
    message: str


def parse_job_error_v1(value: Any) -> JobErrorV1:
    if not isinstance(value, dict) or value.get("class") not in {"transient", "permanent"}:
        raise ValueError("invalid error class")
    code, message = value.get("code"), value.get("message")
    if not isinstance(code, str) or not re.fullmatch(r"[a-z][a-z0-9_]{0,63}", code):
        raise ValueError("invalid error code")
    if not isinstance(message, str) or len(message) > 2000:
        raise ValueError("invalid error message")
    return JobErrorV1(value["class"], code, message)


def parse_face_index_job_v1(value: Any) -> FaceIndexJobV1:
    if not isinstance(value, dict) or value.get("contract_version") != JOB_CONTRACT_VERSION:
        raise ValueError("unsupported job contract version")
    if value.get("type") != "face_index":
        raise ValueError("unsupported job type")
    for field in ("id", "event_id"):
        if not isinstance(value.get(field), str) or not _OPAQUE_ID.fullmatch(value[field]):
            raise ValueError(f"invalid {field}")
    created_at = value.get("created_at")
    if not isinstance(created_at, str):
        raise ValueError("invalid created_at")
    try:
        datetime.fromisoformat(created_at.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError("invalid created_at") from exc
    payload = value.get("payload")
    if not isinstance(payload, dict):
        raise ValueError("invalid payload")
    asset_id, groups = payload.get("asset_id"), payload.get("group_ids")
    if not isinstance(asset_id, str) or not _OPAQUE_ID.fullmatch(asset_id):
        raise ValueError("invalid asset_id")
    if groups is not None and (not isinstance(groups, list) or any(
        not isinstance(group, str) or not _OPAQUE_ID.fullmatch(group) for group in groups
    )):
        raise ValueError("invalid group_ids")
    normalized_groups = tuple(groups) if groups is not None else None
    payload_value = FaceIndexPayloadV1(asset_id, normalized_groups)
    return FaceIndexJobV1(
        JOB_CONTRACT_VERSION,
        value["id"],
        "face_index",
        value["event_id"],
        created_at,
        payload_value,
    )

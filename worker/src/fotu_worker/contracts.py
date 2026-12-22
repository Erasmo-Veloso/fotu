"""Versioned cross-service job contract and validation."""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime
from typing import Any

JOB_CONTRACT_VERSION = "1.0.0"
_OPAQUE_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$")
_UTC_TIMESTAMP = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$")
JOB_ERROR_CODES = frozenset({
    "invalid_contract", "unsupported_contract_version", "authorization_denied",
    "asset_unavailable", "storage_unavailable", "processing_failed", "lease_expired",
    "processing_rejected",
})
JOB_ERROR_RETRYABLE = {
    "invalid_contract": False,
    "unsupported_contract_version": False,
    "authorization_denied": False,
    "asset_unavailable": False,
    "storage_unavailable": True,
    "processing_failed": True,
    "lease_expired": True,
    "processing_rejected": False,
}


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
    code: str
    retryable: bool


def parse_job_error_v1(value: Any) -> JobErrorV1:
    if not isinstance(value, dict) or set(value) != {"code", "retryable"}:
        raise ValueError("invalid error fields")
    if value.get("code") not in JOB_ERROR_CODES:
        raise ValueError("invalid error code")
    if value.get("retryable") is not JOB_ERROR_RETRYABLE[value["code"]]:
        raise ValueError("invalid retryable metadata")
    return JobErrorV1(value["code"], value["retryable"])


def parse_face_index_job_v1(value: Any) -> FaceIndexJobV1:
    if not isinstance(value, dict) or value.get("contract_version") != JOB_CONTRACT_VERSION:
        raise ValueError("unsupported job contract version")
    if value.get("type") != "face_index":
        raise ValueError("unsupported job type")
    for field in ("id", "event_id"):
        if not isinstance(value.get(field), str) or not _OPAQUE_ID.fullmatch(value[field]):
            raise ValueError(f"invalid {field}")
    created_at = value.get("created_at")
    if not isinstance(created_at, str) or not _UTC_TIMESTAMP.fullmatch(created_at):
        raise ValueError("invalid created_at")
    try:
        datetime.fromisoformat(created_at.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError("invalid created_at") from exc
    payload = value.get("payload")
    if not isinstance(payload, dict):
        raise ValueError("invalid payload")
    if "group_ids" not in payload:
        raise ValueError("missing group_ids")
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

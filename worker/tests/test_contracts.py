import json
from pathlib import Path

import pytest

from fotu_worker.contracts import parse_face_index_job_v1, parse_job_error_v1


def test_worker_accepts_shared_face_index_v1_fixture():
    fixture_path = Path(__file__).parents[2] / "contracts/jobs/v1/face-index.json"
    job = parse_face_index_job_v1(json.loads(fixture_path.read_text()))
    assert job.type == "face_index"
    assert job.payload.asset_id == "asset_01J0000000000000000000000"


def test_worker_validates_versioned_error_schema():
    fixture_path = Path(__file__).parents[2] / "contracts/jobs/v1/job-error.json"
    error = parse_job_error_v1(json.loads(fixture_path.read_text()))
    assert error.code == "storage_unavailable"
    assert error.retryable is True
    with pytest.raises(ValueError):
        parse_job_error_v1({"code": "storage_unavailable", "retryable": True, "message": "unsafe"})
    for invalid_error in (
        {"code": "authorization_denied", "retryable": True},
        {"code": "processing_failed", "retryable": False},
    ):
        with pytest.raises(ValueError):
            parse_job_error_v1(invalid_error)
    permanent = parse_job_error_v1({"code": "authorization_denied", "retryable": False})
    assert permanent.retryable is False
    assert parse_job_error_v1({"code": "processing_failed", "retryable": True}).retryable is True


@pytest.mark.parametrize("patch", [
    {"contract_version": "2.0.0"},
    {"payload": {"asset_id": "private/path.jpg", "group_ids": None}},
])
def test_worker_rejects_unsupported_or_non_opaque_values(patch):
    fixture_path = Path(__file__).parents[2] / "contracts/jobs/v1/face-index.json"
    fixture = json.loads(fixture_path.read_text())
    fixture.update(patch)
    with pytest.raises(ValueError):
        parse_face_index_job_v1(fixture)


@pytest.mark.parametrize("created_at", [
    "2026-01-02", "2026-01-02T03:04:05", "2026-01-02T03:04:05+00:00",
    "2026-01-02T03:04:05+01:00",
])
def test_worker_rejects_non_utc_timestamp_forms(created_at):
    fixture_path = Path(__file__).parents[2] / "contracts/jobs/v1/face-index.json"
    fixture = json.loads(fixture_path.read_text())
    fixture["created_at"] = created_at
    with pytest.raises(ValueError):
        parse_face_index_job_v1(fixture)


def test_worker_requires_group_ids_and_accepts_explicit_null_or_array():
    fixture_path = Path(__file__).parents[2] / "contracts/jobs/v1/face-index.json"
    fixture = json.loads(fixture_path.read_text())
    del fixture["payload"]["group_ids"]
    with pytest.raises(ValueError):
        parse_face_index_job_v1(fixture)
    fixture["payload"]["group_ids"] = ["group_1"]
    assert parse_face_index_job_v1(fixture).payload.group_ids == ("group_1",)

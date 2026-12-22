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
    error = parse_job_error_v1(
        {"class": "permanent", "code": "invalid_contract", "message": "Rejected"}
    )
    assert error.error_class == "permanent"
    with pytest.raises(ValueError):
        parse_job_error_v1({"class": "other", "code": "bad", "message": "Rejected"})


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

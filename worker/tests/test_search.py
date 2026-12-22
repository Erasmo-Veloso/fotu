from fotu_worker.faces import FaceEmbedding
from fotu_worker.search import search_event


class FixtureProvider:
    def __init__(self, faces):
        self.faces = faces

    def embed(self, image):
        assert image == b"selfie-fixture"
        return self.faces


class FixtureStore:
    def event_embeddings(self, event_id):
        assert event_id == "event-a"
        return (("asset-1", (1.0, 0.0)), ("asset-1", (0.9, 0.1)), ("asset-2", (0.0, 1.0)))


def test_positive_match_deduplicates_assets_and_keeps_scope():
    result = search_event(
        "event-a",
        b"selfie-fixture",
        FixtureProvider([FaceEmbedding((1.0, 0.0), 0)]),
        FixtureStore(),
        0.8,
    )
    assert result.status == "matches"
    assert result.asset_ids == ("asset-1",)
    assert not hasattr(result, "embedding")


def test_negative_and_threshold_boundary_return_no_results():
    result = search_event(
        "event-a",
        b"selfie-fixture",
        FixtureProvider([FaceEmbedding((-1.0, 0.0), 0)]),
        FixtureStore(),
        0.8,
    )
    assert result == type(result)("no_results", ())


def test_ambiguous_selfie_is_not_searched():
    result = search_event(
        "event-a",
        b"selfie-fixture",
        FixtureProvider(
            [FaceEmbedding((1.0, 0.0), 0), FaceEmbedding((0.0, 1.0), 1)]
        ),
        FixtureStore(),
        0.8,
    )
    assert result.status == "ambiguous"
    assert result.asset_ids == ()

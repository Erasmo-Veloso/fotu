from fotu_worker.faces import FaceEmbedding
from fotu_worker.indexing import index_asset


class FixtureProvider:
    name = "fixture"
    model_version = "fixture-v1"

    def embed(self, image):
        return (FaceEmbedding((0.1, 0.2), 0),)


class MemoryStore:
    def __init__(self):
        self.embeddings = {}
        self.members = set()

    def read_asset(self, event_id, asset_id):
        return b"fixture-image"

    def replace_asset_embeddings(self, event_id, asset_id, provider, model_version, embeddings):
        self.embeddings[(event_id, asset_id)] = (provider, model_version, tuple(embeddings))

    def add_memberships(self, event_id, asset_id, group_ids):
        self.members.update((event_id, group, asset_id) for group in group_ids)


def test_index_is_idempotent_and_asset_can_join_multiple_groups():
    store = MemoryStore()
    assert index_asset("event-a", "asset-1", ["g1", "g2", "g1"], FixtureProvider(), store) == 1
    assert index_asset("event-a", "asset-1", ["g1", "g2"], FixtureProvider(), store) == 1
    assert len(store.embeddings) == 1
    assert len(store.members) == 2
    assert ("event-b", "g1", "asset-1") not in store.members


def test_provider_failure_leaves_store_unmodified():
    class BrokenProvider(FixtureProvider):
        def embed(self, image):
            raise RuntimeError("model inference failed")

    store = MemoryStore()
    try:
        index_asset("event-a", "asset-1", ["g1"], BrokenProvider(), store)
    except RuntimeError as error:
        assert str(error) == "model inference failed"
    else:
        raise AssertionError("expected provider failure")
    assert not store.embeddings
    assert not store.members

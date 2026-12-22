"""Command-line entrypoint for the Fotu worker foundation."""

import json
import os
import time

from .adapters import PostgresSearchStore, WorkerConfig, configured_adapters
from .faces import configured_provider
from .health import get_health
from .indexing import dispatch_one
from .search_server import serve


def main() -> None:
    """Print a machine-readable health response for local smoke checks."""

    mode = os.getenv("FOTU_WORKER_MODE", "health")
    if mode == "health":
        print(json.dumps(get_health().__dict__, sort_keys=True))
        return
    config = WorkerConfig.from_env()
    queue, store, pool = configured_adapters(config)
    provider = configured_provider()
    try:
        if mode == "face-search":
            serve(provider, PostgresSearchStore(pool))
            return
        if mode != "face-index":
            raise RuntimeError("FOTU_WORKER_MODE must be health, face-index, or face-search")
        while True:
            if not dispatch_one(queue, store, provider):
                time.sleep(1)
    finally:
        pool.close()


if __name__ == "__main__":
    main()

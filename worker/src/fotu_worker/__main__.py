"""Command-line entrypoint for the Fotu worker foundation."""

import json
import os
import time

from .adapters import WorkerConfig, configured_adapters
from .faces import configured_provider
from .health import get_health
from .indexing import dispatch_one


def main() -> None:
    """Print a machine-readable health response for local smoke checks."""

    if os.getenv("FOTU_WORKER_MODE", "health") != "face-index":
        print(json.dumps(get_health().__dict__, sort_keys=True))
        return
    config = WorkerConfig.from_env()
    queue, store, pool = configured_adapters(config)
    provider = configured_provider()
    try:
        while True:
            if not dispatch_one(queue, store, provider):
                time.sleep(1)
    finally:
        pool.close()


if __name__ == "__main__":
    main()

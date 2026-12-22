"""Command-line entrypoint for the Fotu worker foundation."""

import json

from .health import get_health


def main() -> None:
    """Print a machine-readable health response for local smoke checks."""

    print(json.dumps(get_health().__dict__, sort_keys=True))


if __name__ == "__main__":
    main()

"""Compatibility CLI: generate replay data without overwriting project source or .env."""

import runpy
import sys
from pathlib import Path


if __name__ == "__main__":
    backend = Path(__file__).resolve().parent / "backend"
    sys.path.insert(0, str(backend))
    if len(sys.argv) == 1:
        sys.argv.append("--help")
    runpy.run_path(str(backend / "pipeline.py"), run_name="__main__")

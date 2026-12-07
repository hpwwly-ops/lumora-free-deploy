"""Import an SQLite backup into the PostgreSQL database in DATABASE_URL."""

import argparse
import sys
from pathlib import Path

from yinluren.db import ImportFailure, import_sqlite


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Path to a consistent SQLite backup.")
    args = parser.parse_args()

    try:
        profiles, settings = import_sqlite(args.source)
    except ImportFailure as error:
        print(f"Import failed and no rows were committed. {error}", file=sys.stderr)
        return 1
    except Exception as error:
        print(f"Import failed ({type(error).__name__}).", file=sys.stderr)
        return 1

    print(f"Verified {profiles} profiles and {settings} settings in the destination.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "lumora.db"

_PROFILE_COLUMNS = (
    "id", "label", "name", "gender", "birth_date", "birth_time_slot",
    "branch", "zodiac", "country", "province", "city", "occupation",
    "consent", "is_self", "updated_at", "timezone_calibration",
)
_PROFILE_INSERT = (
    f"INSERT INTO profiles ({', '.join(_PROFILE_COLUMNS)}) "
    f"VALUES ({', '.join(['?'] * len(_PROFILE_COLUMNS))})"
)
_SETTING_INSERT = "INSERT INTO app_settings (key, value) VALUES (?, ?)"


class ImportFailure(Exception):
    """A migration error with a message safe to print."""


def _postgres_connection(database_url):
    from psycopg import connect
    from psycopg.rows import dict_row

    return connect(database_url, row_factory=dict_row, connect_timeout=10)


def get_conn():
    database_url = os.environ.get("DATABASE_URL", "").strip()
    if database_url:
        return _postgres_connection(database_url)
    if os.environ.get("LUMORA_REQUIRE_DATABASE_URL") == "1":
        raise RuntimeError("DATABASE_URL is required for this deployment.")

    conn = sqlite3.connect(DB_PATH)
    conn.execute("PRAGMA journal_mode=MEMORY")
    conn.row_factory = sqlite3.Row
    return conn


@contextmanager
def _transaction(conn):
    try:
        yield conn
        conn.commit()
    except BaseException:
        conn.rollback()
        raise
    finally:
        conn.close()


def _execute(conn, statement, params=()):
    if not params:
        return conn.execute(statement)
    if not isinstance(conn, sqlite3.Connection):
        statement = statement.replace("?", "%s")
    return conn.execute(statement, params)


def _initialize_schema(conn):
    is_sqlite = isinstance(conn, sqlite3.Connection)
    if is_sqlite:
        conn.execute("BEGIN IMMEDIATE")
    else:
        conn.execute("SELECT pg_advisory_xact_lock(hashtext('lumora-schema'))")

    # Keep the legacy text dates and integer booleans on both backends.
    conn.execute("""
        CREATE TABLE IF NOT EXISTS profiles (
            id TEXT PRIMARY KEY,
            label TEXT NOT NULL,
            name TEXT NOT NULL,
            gender TEXT NOT NULL,
            birth_date TEXT NOT NULL,
            birth_time_slot TEXT NOT NULL,
            branch TEXT NOT NULL,
            zodiac TEXT NOT NULL,
            country TEXT NOT NULL,
            province TEXT NOT NULL,
            city TEXT NOT NULL,
            occupation TEXT NOT NULL,
            consent INTEGER NOT NULL,
            is_self INTEGER NOT NULL,
            updated_at TEXT NOT NULL,
            timezone_calibration TEXT
        )
    """)

    if is_sqlite:
        columns = conn.execute("PRAGMA table_info(profiles)").fetchall()
        if not any(column["name"] == "timezone_calibration" for column in columns):
            conn.execute("ALTER TABLE profiles ADD COLUMN timezone_calibration TEXT")
    else:
        conn.execute("ALTER TABLE profiles ADD COLUMN IF NOT EXISTS timezone_calibration TEXT")

    conn.execute("""
        CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
    """)


def init_db():
    with _transaction(get_conn()) as conn:
        _initialize_schema(conn)


def purge_delivery_demo_profiles() -> int:
    with _transaction(get_conn()) as conn:
        cursor = conn.execute("""
            DELETE FROM profiles
            WHERE label = '測試他者'
               OR label = 'Demo Profile'
               OR label LIKE 'CRUD Smoke Test %'
               OR label LIKE 'CRUD Updated %'
               OR label = 'SmokeTest'
               OR label LIKE 'Demo %'
               OR (
                    label = '我的命單'
                    AND name = ''
                    AND gender = '女'
                    AND country = 'Taiwan'
                    AND province = 'Taipei'
                    AND city = 'Taipei'
                    AND occupation = 'Engineer'
                    AND is_self = 1
               )
               OR (
                    label = '我的命局資料'
                    AND name = ''
                    AND gender = '男'
                    AND country = 'Taiwan'
                    AND province = 'Tainan City'
                    AND city = '台南市'
                    AND occupation = '建築 / 地產'
                    AND is_self = 0
               )
        """)
        return cursor.rowcount or 0


def _profile_values(row):
    item = dict(row)
    item.setdefault("timezone_calibration", None)
    return tuple(item[column] for column in _PROFILE_COLUMNS)


def row_to_dict(row) -> Dict[str, Any]:
    item = dict(zip(_PROFILE_COLUMNS, _profile_values(row)))
    item["consent"] = bool(item["consent"])
    item["is_self"] = bool(item["is_self"])
    return item


def list_profiles() -> List[Dict[str, Any]]:
    with _transaction(get_conn()) as conn:
        rows = conn.execute(
            "SELECT * FROM profiles ORDER BY is_self DESC, updated_at DESC"
        ).fetchall()
        return [row_to_dict(row) for row in rows]


def get_profile(profile_id: str) -> Optional[Dict[str, Any]]:
    with _transaction(get_conn()) as conn:
        row = _execute(conn, "SELECT * FROM profiles WHERE id = ?", (profile_id,)).fetchone()
        return row_to_dict(row) if row else None


def create_profile(item: Dict[str, Any]) -> Dict[str, Any]:
    storage_item = {**item, "consent": int(bool(item["consent"])), "is_self": int(bool(item["is_self"]))}
    with _transaction(get_conn()) as conn:
        _execute(conn, _PROFILE_INSERT, _profile_values(storage_item))
    return item


def _get_profile_for_write(conn, profile_id):
    statement = "SELECT * FROM profiles WHERE id = ?"
    if isinstance(conn, sqlite3.Connection):
        conn.execute("BEGIN IMMEDIATE")
    else:
        statement += " FOR UPDATE"
    row = _execute(conn, statement, (profile_id,)).fetchone()
    return row_to_dict(row) if row else None


def update_profile(profile_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    with _transaction(get_conn()) as conn:
        existing = _get_profile_for_write(conn, profile_id)
        if existing is None:
            return None

        existing.update(updates)
        storage_item = {
            **existing,
            "consent": int(bool(existing["consent"])),
            "is_self": int(bool(existing["is_self"])),
        }
        assignments = ", ".join(f"{column} = ?" for column in _PROFILE_COLUMNS[1:])
        _execute(
            conn,
            f"UPDATE profiles SET {assignments} WHERE id = ?",
            (*_profile_values(storage_item)[1:], profile_id),
        )
        return existing


def delete_profile(profile_id: str) -> Optional[Dict[str, Any]]:
    with _transaction(get_conn()) as conn:
        existing = _get_profile_for_write(conn, profile_id)
        if existing is None:
            return None

        _execute(conn, "DELETE FROM profiles WHERE id = ?", (profile_id,))
        return existing


def get_setting(key: str, default: Optional[str] = None) -> Optional[str]:
    with _transaction(get_conn()) as conn:
        row = _execute(conn, "SELECT value FROM app_settings WHERE key = ?", (key,)).fetchone()
        return row["value"] if row else default


def set_setting(key: str, value: str) -> None:
    with _transaction(get_conn()) as conn:
        _execute(
            conn,
            _SETTING_INSERT + " ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            (key, value),
        )


def import_sqlite(source: Path) -> tuple[int, int]:
    database_url = os.environ.get("DATABASE_URL", "").strip()
    if not database_url:
        raise ImportFailure("Set DATABASE_URL to the destination PostgreSQL database.")

    source_uri = source.resolve().as_uri() + "?mode=ro"
    with _transaction(sqlite3.connect(source_uri, uri=True)) as sqlite_conn:
        sqlite_conn.row_factory = sqlite3.Row
        sqlite_conn.execute("BEGIN")
        integrity = sqlite_conn.execute("PRAGMA quick_check").fetchall()
        if [row[0] for row in integrity] != ["ok"]:
            raise ImportFailure("The SQLite backup did not pass its integrity check.")
        profiles = sqlite_conn.execute("SELECT * FROM profiles").fetchall()
        settings = sqlite_conn.execute("SELECT key, value FROM app_settings").fetchall()

    with _transaction(_postgres_connection(database_url)) as postgres_conn:
        _initialize_schema(postgres_conn)
        postgres_conn.execute("LOCK TABLE profiles, app_settings IN SHARE ROW EXCLUSIVE MODE")
        for row in profiles:
            values = _profile_values(row)
            result = _execute(
                postgres_conn, _PROFILE_INSERT + " ON CONFLICT(id) DO NOTHING", values
            )
            if result.rowcount == 0:
                existing = _execute(
                    postgres_conn, "SELECT * FROM profiles WHERE id = ?", (row["id"],)
                ).fetchone()
                if _profile_values(existing) != values:
                    raise ImportFailure("A destination profile differs from the backup.")
        for row in settings:
            result = _execute(
                postgres_conn, _SETTING_INSERT + " ON CONFLICT(key) DO NOTHING",
                (row["key"], row["value"]),
            )
            if result.rowcount == 0:
                existing = _execute(
                    postgres_conn, "SELECT value FROM app_settings WHERE key = ?", (row["key"],)
                ).fetchone()
                if existing["value"] != row["value"]:
                    raise ImportFailure("A destination setting differs from the backup.")

    return len(profiles), len(settings)

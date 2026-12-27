"""Run once before the initial full sync: python -m apps.essearch.install_sync."""
import os
from contextlib import closing

# Each event invalidates a key, never a cached copy of a row. InnoDB commits the
# event with the source write. Foreign keys in the project dump restrict deletes
# of referenced authors and titles; link and passage changes have their own events.
# Only changes to projected columns should invalidate the index.
TRIGGERS = {
    "documents": ("doc", "doc_id", "doc_title dynasty category_type doc_specific_category "
                  "doc_style doc_theme doc_type compilation_time printing_time publication_time "
                  "source completeness"),
    "document_author_links": ("doc", "doc_id", "author_id"),
    "full_text_1": ("text", "full_text_id", "doc_id title_id full_text page_number page_type"),
    "titles": ("title", "title_id", "title_name title_level"),
    "authors": ("author", "author_id", "author_name"),
}


def enqueue(kind, key):
    return f"INSERT INTO es_sync_events (kind, entity_id) SELECT '{kind}', {key} WHERE {key} IS NOT NULL;"


def triggers():
    for table, (kind, field, projected) in TRIGGERS.items():
        for operation in ("INSERT", "UPDATE", "DELETE"):
            name = f"leishu_es_v1_{table}_{operation.lower()}"
            old, new = f"OLD.{field}", f"NEW.{field}"
            statements = []
            if operation != "DELETE":
                statements.append(enqueue(kind, new))
            if operation == "DELETE":
                statements.append(enqueue(kind, old))
            elif operation == "UPDATE":
                statements.append(f"IF NOT ({old} <=> {new}) THEN {enqueue(kind, old)} END IF;")
            # The first/last passage replaces/restores the doc-N fallback.
            if kind == "text":
                before = enqueue("placeholder", "OLD.doc_id")
                after = enqueue("placeholder", "NEW.doc_id")
                if operation == "UPDATE":
                    statements.append(f"IF NOT (OLD.doc_id <=> NEW.doc_id) THEN {before} {after} END IF;")
                else:
                    statements.append(before if operation == "DELETE" else after)
            body = " ".join(statements)
            if operation == "UPDATE":
                # Compare bytes even under case-insensitive source collations.
                same = " AND ".join(
                    f"(CAST(OLD.{col} AS BINARY) <=> CAST(NEW.{col} AS BINARY))"
                    for col in [field, *projected.split()]
                )
                body = f"IF NOT ({same}) THEN {body} END IF;"
            yield name, f"CREATE TRIGGER {name} AFTER {operation} ON {table} FOR EACH ROW BEGIN {body} END"


def install(cursor):
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS es_sync_events (
            event_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            kind ENUM('text','doc','title','author','placeholder') NOT NULL,
            entity_id BIGINT UNSIGNED NOT NULL
        ) ENGINE=InnoDB
    """)
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS es_sync_state (
            id TINYINT PRIMARY KEY,
            index_uuid VARCHAR(64) NULL
        ) ENGINE=InnoDB
    """)
    cursor.execute("SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()")
    existing = {row[0] for row in cursor.fetchall()}
    missing = [sql for name, sql in triggers() if name not in existing]
    if missing:
        # DDL commits implicitly. Incomplete installations must fail closed.
        cursor.execute("DELETE FROM es_sync_state WHERE id=1")
        for sql in missing:
            cursor.execute(sql)
    cursor.execute("INSERT IGNORE INTO es_sync_state (id) VALUES (1)")


if __name__ == "__main__":
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "leishu_server.settings")
    from utils.database import connect_db

    with closing(connect_db(autocommit=True)) as connection, connection.cursor() as cursor:
        install(cursor)
    print("ES 变更记录已安装。首次安装或修复后，请先对新索引执行全量同步。")

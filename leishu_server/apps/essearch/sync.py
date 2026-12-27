"""Passage projection and transactional consumption of the MySQL change queue."""
from collections import defaultdict
from contextlib import closing, contextmanager

import pymysql
from elasticsearch import NotFoundError
from elasticsearch.helpers import streaming_bulk

from utils.database import connect_db

BATCH = 500


class SyncConflict(Exception):
    """The caller should retry later or prepare a baseline first."""


class RefreshFailed(Exception):
    """Elasticsearch responded, but could not refresh all shards."""


def refresh_index(es, index):
    if es.indices.refresh(index=index)["_shards"]["failed"]:
        raise RefreshFailed("Elasticsearch refresh reported failed shards")


@contextmanager
def sync_connection():
    # The advisory lock belongs to this connection and is released on close,
    # including when bulk, refresh or the acknowledgement fails.
    with closing(connect_db()) as conn, conn.cursor() as cursor:
        cursor.execute("SELECT GET_LOCK(CONCAT('leishu.es.', MD5(DATABASE())), 0)")
        if cursor.fetchone()[0] != 1:
            raise SyncConflict("已有同步任务运行中，请稍后重试")
        cursor.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
        cursor.execute("START TRANSACTION WITH CONSISTENT SNAPSHOT")
        yield conn
        conn.commit()


def baseline(cursor):
    try:
        cursor.execute("SELECT index_uuid FROM es_sync_state WHERE id=1")
    except pymysql.MySQLError as exc:
        if exc.args[0] != 1146:  # The original full endpoint also works before installation.
            raise
        return None
    return cursor.fetchone()


def index_uuid(es, index):
    try:
        settings = es.indices.get_settings(index=index, name="index.uuid")
    except NotFoundError:
        raise SyncConflict("目标索引不存在，请先执行全量同步")
    if index not in settings:
        raise SyncConflict("请使用具体的 ES 索引名")
    return settings[index]["settings"]["index"]["uuid"]


def record_baseline(cursor, target, created):
    if created:
        # Only a brand-new index is guaranteed free of historical deletions.
        # Its full projection already covers events visible in our snapshot.
        last = 0
        while True:
            cursor.execute("SELECT event_id FROM es_sync_events WHERE event_id > %s "
                           "ORDER BY event_id LIMIT %s", (last, BATCH))
            ids = tuple(row[0] for row in cursor.fetchall())
            if not ids:
                break
            cursor.execute("DELETE FROM es_sync_events WHERE event_id IN %s", (ids,))
            last = ids[-1]
    cursor.execute("UPDATE es_sync_state SET index_uuid=%s WHERE id=1", (target,))


FIELDS = """
    SELECT d.doc_id, d.doc_title, d.dynasty,
           CAST(d.category_type AS UNSIGNED) AS category_type,
           d.doc_specific_category, d.doc_style, d.doc_theme, d.doc_type,
           d.compilation_time, d.printing_time, d.publication_time, d.source,
           d.completeness, t.title_name, t.title_level,
           f.full_text_id, f.title_id, f.full_text, f.page_number, f.page_type,
"""
AUTHORS = """
    SELECT GROUP_CONCAT(DISTINCT a.author_name ORDER BY a.author_name)
    FROM document_author_links dal JOIN authors a ON a.author_id = dal.author_id
    WHERE dal.doc_id = d.doc_id
"""
TABLES = """
    FROM documents d
    LEFT JOIN full_text_1 f ON f.doc_id = d.doc_id
    LEFT JOIN titles t ON t.title_id = f.title_id
"""
FULL_SQL = FIELDS + "authors.author_name " + TABLES + """
    LEFT JOIN (
        SELECT dal.doc_id, GROUP_CONCAT(DISTINCT a.author_name ORDER BY a.author_name) AS author_name
        FROM document_author_links dal JOIN authors a ON a.author_id = dal.author_id
        GROUP BY dal.doc_id
    ) authors ON authors.doc_id = d.doc_id
"""
# Restricted reads must also avoid aggregating every book's authors.
FILTERS = {
    "doc": "d.doc_id IN %s",
    "title": "f.title_id IN %s",
    "text": "f.full_text_id IN %s",
    "placeholder": "d.doc_id IN %s AND f.full_text_id IS NULL",
}


def passage_actions(conn, index, kind=None, ids=None):
    with conn.cursor(pymysql.cursors.SSDictCursor) as cursor:
        if kind is None:
            cursor.execute(FULL_SQL)
        else:
            if not ids:
                return
            sql = FIELDS + f"({AUTHORS}) AS author_name " + TABLES + " WHERE " + FILTERS[kind]
            cursor.execute(sql, (tuple(ids),))
        for row in cursor:
            text_id = row["full_text_id"]
            key = f"text-{text_id}" if text_id is not None else f"doc-{row['doc_id']}"
            yield {"_index": index, "_id": key, "_source": row}


def changed_actions(conn, index, events):
    keys = defaultdict(set)
    for _, kind, entity_id in events:
        keys[kind].add(entity_id)
    if keys["author"]:
        with conn.cursor() as cursor:
            cursor.execute("""
                SELECT DISTINCT doc_id FROM document_author_links
                WHERE author_id IN %s AND doc_id IS NOT NULL
            """, (tuple(keys["author"]),))
            keys["doc"].update(row[0] for row in cursor)

    # A book change subsumes its titles and passages; a title subsumes its
    # passages. Keep only pending keys, even when a book contains millions of rows.
    placeholders = keys["placeholder"] | keys["doc"]
    texts = keys["text"]
    for scope in ("doc", "title", "text", "placeholder"):
        ids = placeholders - keys["doc"] if scope == "placeholder" else keys[scope]
        for action in passage_actions(conn, index, scope, ids):
            row = action["_source"]
            if scope == "title" and row["doc_id"] in keys["doc"]:
                continue
            if row["full_text_id"] is None:
                placeholders.discard(row["doc_id"])
            else:
                texts.discard(row["full_text_id"])
                if scope == "doc" and row["doc_id"] not in keys["placeholder"]:
                    placeholders.discard(row["doc_id"])
            yield action

    # These keys no longer have a source row in the same consistent snapshot.
    for prefix, missing in (("text", texts), ("doc", placeholders)):
        for pk in missing:
            yield {"_op_type": "delete", "_index": index, "_id": f"{prefix}-{pk}"}


def sync_incremental(es, index):
    with sync_connection() as conn, conn.cursor() as cursor:
        state = baseline(cursor)
        if not state:
            raise SyncConflict("请先运行 python -m apps.essearch.install_sync 并执行全量同步")
        if not state[0] or state[0] != index_uuid(es, index):
            raise SyncConflict("当前索引缺少同步基线，请先执行全量同步")

        cursor.execute("""
            SELECT event_id, kind, entity_id FROM es_sync_events
            ORDER BY event_id LIMIT %s
        """, (BATCH + 1,))
        rows = cursor.fetchall()
        events = rows[:BATCH]
        result = dict(success=0, failed=0, indexed=0, deleted=0, missing=0,
                      events=len(events), has_more=len(rows) > BATCH)
        if not events:
            return result

        actions = changed_actions(conn, index, events)
        for ok, item in streaming_bulk(es.options(request_timeout=60), actions,
                                       chunk_size=BATCH, raise_on_error=False):
            op, info = next(iter(item.items()))
            if ok:
                result["deleted" if op == "delete" else "indexed"] += 1
            elif op == "delete" and info.get("status") == 404 and info.get("result") == "not_found":
                result["missing"] += 1  # already absent on replay
            else:
                result["failed"] += 1
                continue
            result["success"] += 1

        if not result["failed"]:
            refresh_index(es, index)
            if index_uuid(es, index) != state[0]:
                raise SyncConflict("同步期间索引已切换，请重新建立全量基线")
            # AUTO_INCREMENT allocation order is not commit order. Never acknowledge
            # an unseen event with a range delete or a MAX(event_id) watermark.
            cursor.execute("DELETE FROM es_sync_events WHERE event_id IN %s",
                           (tuple(row[0] for row in events),))
        else:
            result["has_more"] = True
        return result

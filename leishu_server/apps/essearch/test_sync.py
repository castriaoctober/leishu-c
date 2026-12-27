"""Run from leishu_server with LEISHU_SYNC_INTEGRATION=1 and isolated local services."""
import os
import re
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

import pymysql
from django.conf import settings
from django.test import Client, SimpleTestCase, override_settings

from . import sync, views
from .install_sync import install
from utils.database import connect_db


@override_settings(ALLOWED_HOSTS=["testserver"])
class EndpointTests(SimpleTestCase):
    def test_post_only(self):
        self.assertEqual(Client().get("/essearch/sync_incremental_data/").status_code, 405)

    def test_incremental_never_falls_back(self):
        with patch.object(views, "sync_passages") as full, patch.object(
                views, "sync_incremental", side_effect=sync.SyncConflict("no baseline")):
            response = Client().post("/essearch/sync_incremental_data/")
            self.assertEqual(response.status_code, 409)
            full.assert_not_called()


@unittest.skipUnless(os.getenv("LEISHU_SYNC_INTEGRATION") == "1", "requires local MySQL and ES")
@override_settings(ALLOWED_HOSTS=["testserver"])
class SyncIntegration(SimpleTestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        # Only read the five CREATE TABLE definitions, never run the dump or load user rows.
        dump = Path(__file__).resolve().parents[2] / "utils" / "250717三本加上版本.sql"
        sql = dump.read_text(encoding="utf-8")
        cls.ddl = [re.search(r"CREATE TABLE `" + table + r"` .*?ENGINE=InnoDB", sql, re.S)[0]
                   for table in ("documents", "titles", "authors", "document_author_links", "full_text_1")]

    def setUp(self):
        self.name = "leishu_sync_test_" + uuid4().hex
        self.client = Client()
        self.enterContext(patch.object(views, "INDEX_NAME", self.name))
        self.enterContext(patch.dict(settings.DB_CONFIG, db=self.name))
        admin = self.enterContext(closing(pymysql.connect(**dict(settings.DB_CONFIG, db=None), autocommit=True)))
        cur = self.enterContext(admin.cursor())
        cur.execute(f"CREATE DATABASE `{self.name}` CHARACTER SET utf8mb4")
        self.addCleanup(cur.execute, f"DROP DATABASE `{self.name}`")
        self.addCleanup(views.es.indices.delete, index=self.name, ignore_unavailable=True)
        self.db = self.enterContext(closing(connect_db(autocommit=True)))
        self.cur = self.enterContext(self.db.cursor())
        for ddl in self.ddl:
            self.cur.execute(ddl)
        self.cur.execute("INSERT INTO documents (doc_id,doc_title) VALUES (1,'甲'),(2,'乙'),(3,'丙')")
        self.cur.execute("INSERT INTO titles (title_id,doc_id,title_name) VALUES (4,1,'卷一'),(5,1,'卷二')")
        self.cur.execute("INSERT INTO authors (author_id,author_name) VALUES (6,'作者')")
        self.cur.execute("INSERT INTO document_author_links (doc_id,author_id) VALUES (1,6)")
        self.cur.execute("""
            INSERT INTO full_text_1
              (full_text_id,doc_id,title_id,full_text,full_text_order,title_level,text_type)
            VALUES (7,1,4,'天地',1,'h1',1),(8,1,5,'日月',2,'h1',1),(9,2,NULL,'山川',1,'h1',1)
        """)

    def post(self, status=200, route="sync_incremental_data"):
        response = self.client.post(f"/essearch/{route}/")
        self.assertEqual(response.status_code, status, response.content)
        return response.json()

    def bootstrap(self):
        install(self.cur)
        self.assertEqual(self.post(route="sync_data")["success"], 4)

    def get(self, key):
        return views.es.get(index=self.name, id=key)

    def test_baseline_and_lock(self):
        self.post(409)
        self.post(route="sync_data")
        install(self.cur)
        self.post(409)
        self.bootstrap()
        install(self.cur)
        self.assertEqual(self.post()["total"], 0)
        with sync.sync_connection():
            self.post(409)
            self.post(409, "sync_data")
        views.es.indices.delete(index=self.name)
        self.post(409)
        views.ensure_index()
        self.post(409)

    def test_one_edit_and_metadata(self):
        self.bootstrap()
        self.cur.execute("UPDATE documents SET doc_image='other' WHERE doc_id=1")
        self.cur.execute("UPDATE full_text_1 SET full_text=full_text WHERE full_text_id=7")
        self.assertEqual(self.post()["events"], 0)
        self.cur.execute("UPDATE full_text_1 SET full_text='星辰' WHERE full_text_id=7")
        self.assertEqual(self.post()["total"], 1)
        self.assertEqual(self.get("text-7")["_source"]["full_text"], "星辰")
        self.assertEqual(self.get("text-8")["_version"], 1)
        with patch.object(sync, "streaming_bulk") as bulk:
            self.assertEqual(self.post()["total"], 0)
            bulk.assert_not_called()
        self.cur.execute("UPDATE titles SET title_name='卷首' WHERE title_id=4")
        self.assertEqual(self.post()["indexed"], 1)
        self.assertEqual(self.get("text-7")["_source"]["title_name"], "卷首")
        self.cur.execute("UPDATE authors SET author_name='新作者' WHERE author_id=6")
        self.cur.execute("UPDATE documents SET doc_title='新书' WHERE doc_id=1")
        self.cur.execute("UPDATE full_text_1 SET page_number=2 WHERE full_text_id=8")
        self.assertEqual(self.post()["indexed"], 2)
        self.assertEqual(self.get("text-8")["_source"]["author_name"], "新作者")
        self.cur.execute("UPDATE document_author_links SET doc_id=2 WHERE author_id=6")
        self.assertEqual(self.post()["indexed"], 3)
        self.assertIsNone(self.get("text-7")["_source"]["author_name"])
        self.assertEqual(self.get("text-9")["_source"]["author_name"], "新作者")

    def test_large_book_and_initial_snapshot(self):
        self.cur.executemany("""
            INSERT INTO full_text_1
              (full_text_id,doc_id,full_text,full_text_order,title_level,text_type)
            VALUES (%s,1,'测试段落',%s,'h1',1)
        """, [(i, i) for i in range(100, 10100)])
        install(self.cur)
        self.cur.execute("UPDATE full_text_1 SET page_number=5 WHERE full_text_id=101")
        self.assertEqual(self.post(route="sync_data")["success"], 10004)
        self.assertEqual(self.post()["events"], 0)
        self.cur.execute("UPDATE full_text_1 SET full_text='修订' WHERE full_text_id=5100")
        result = self.post()
        self.assertEqual((result["events"], result["indexed"], result["total"]), (1, 1, 1))
        self.assertEqual(self.get("text-5100")["_source"]["full_text"], "修订")
        self.assertEqual(self.get("text-5099")["_version"], 1)
        self.assertEqual(self.post()["total"], 0)

    def test_insert_move_delete(self):
        self.bootstrap()
        self.cur.execute("""
            INSERT INTO full_text_1 (full_text_id,doc_id,full_text,full_text_order,title_level,text_type)
            VALUES (10,3,'风雨',1,'h1',1)
        """)
        self.assertEqual(self.post()["deleted"], 1)
        self.assertFalse(views.es.exists(index=self.name, id="doc-3"))
        self.cur.execute("UPDATE full_text_1 SET doc_id=2 WHERE full_text_id=10")
        self.post()
        self.assertEqual(self.get("text-10")["_source"]["doc_id"], 2)
        self.assertIsNone(self.get("doc-3")["_source"]["full_text_id"])
        self.cur.execute("DELETE FROM full_text_1 WHERE doc_id=2")
        self.assertEqual(self.post()["deleted"], 2)
        self.assertFalse(views.es.exists(index=self.name, id="text-9"))
        self.assertEqual(self.get("doc-2")["_source"]["doc_title"], "乙")
        self.cur.execute("DELETE FROM documents WHERE doc_id=2")
        self.assertEqual(self.post()["deleted"], 1)

    def test_rollback_and_late_commit(self):
        self.bootstrap()
        with closing(connect_db()) as other, other.cursor() as cur:
            cur.execute("UPDATE full_text_1 SET full_text='撤销' WHERE full_text_id=7")
            other.rollback()
            self.assertEqual(self.post()["events"], 0)
            cur.execute("UPDATE full_text_1 SET full_text='迟交' WHERE full_text_id=7")
            self.cur.execute("UPDATE full_text_1 SET full_text='先交' WHERE full_text_id=8")
            self.assertEqual(self.post()["indexed"], 1)
            other.commit()
        self.assertEqual(self.post()["indexed"], 1)
        self.assertEqual(self.get("text-7")["_source"]["full_text"], "迟交")

    def test_retry_and_batch_boundary(self):
        self.bootstrap()
        self.cur.execute("UPDATE full_text_1 SET page_number=3 WHERE doc_id=1")
        with patch.object(sync, "streaming_bulk", return_value=[
                (True, {"index": {}}), (False, {"index": {"status": 429}})]):
            self.assertEqual(self.post(502)["failed"], 1)
        with patch.object(sync, "BATCH", 1):
            self.assertTrue(self.post()["has_more"])
            self.assertFalse(self.post()["has_more"])
        self.assertEqual(self.get("text-8")["_source"]["page_number"], 3)
        self.cur.execute("DELETE FROM full_text_1 WHERE full_text_id=7")
        with patch.object(views.es.indices, "refresh", return_value={"_shards": {"failed": 1}}):
            with self.assertLogs(views.logger, level="ERROR"):
                self.post(503)
        self.assertGreaterEqual(self.post()["missing"], 1)
        self.assertEqual(self.post()["events"], 0)

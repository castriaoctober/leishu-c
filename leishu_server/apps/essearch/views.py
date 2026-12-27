from django.http import JsonResponse
from django.conf import settings
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from elasticsearch import ApiError, Elasticsearch, NotFoundError, TransportError
from elasticsearch.helpers import bulk
import pymysql
from utils.database import connect_db
import json
from html import escape
import logging
import warnings
from elasticsearch import ElasticsearchWarning

from .sync import (
    RefreshFailed, SyncConflict, baseline, index_uuid, passage_actions,
    record_baseline, refresh_index, sync_connection, sync_incremental,
)

# 配置日志
logger = logging.getLogger(__name__)

# 忽略Elasticsearch安全警告
warnings.filterwarnings("ignore", category=ElasticsearchWarning)

# 数据库连接配置
DB_CONFIG = settings.DB_CONFIG

# 初始化Elasticsearch客户端
ES_CONFIG = settings.ES_CONFIG
es = Elasticsearch(**ES_CONFIG)

INDEX_NAME = settings.ES_INDEX_NAME


def ensure_index():
    """Return True only when this call created a fresh index."""
    if es.indices.exists(index=INDEX_NAME):
        return False
    numbers = ("doc_id", "full_text_id", "title_id", "page_number")
    keywords = (
        "dynasty", "category_type", "doc_specific_category", "doc_style", "doc_theme",
        "doc_type", "title_level", "page_type", "compilation_time", "printing_time",
        "publication_time", "source", "completeness",
    )
    analyzed = ("doc_title", "title_name", "full_text", "author_name")
    mapping = {
        **{field: {"type": "integer"} for field in numbers},
        **{field: {"type": "keyword"} for field in keywords},
        **{field: {"type": "text", "analyzer": settings.ES_ANALYZER} for field in analyzed},
    }
    try:
        es.indices.create(index=INDEX_NAME, mappings={"properties": mapping})
    except ApiError as error:
        if error.error != "resource_already_exists_exception":
            raise
        return False
    return True


@csrf_exempt
@require_http_methods(["POST"])
def create_es_index(request):
    try:
        ensure_index()
    except (ApiError, TransportError):
        logger.exception("Could not create Elasticsearch index")
        return JsonResponse({"status": "error", "message": "Elasticsearch 索引创建失败"}, status=503)
    return JsonResponse({"status": "success", "message": f"索引 {INDEX_NAME} 已就绪"})


def sync_passages(doc_id=None):
    with sync_connection() as conn, conn.cursor() as cursor:
        created = ensure_index()
        track = doc_id is None and baseline(cursor) is not None
        if track:
            target = index_uuid(es, INDEX_NAME)
        actions = (passage_actions(conn, INDEX_NAME) if doc_id is None else
                   passage_actions(conn, INDEX_NAME, "doc", [doc_id]))
        counts = bulk(
            es.options(request_timeout=60), actions,
            chunk_size=500, raise_on_error=False, stats_only=True,
        )
        refresh_index(es, INDEX_NAME)
        if track and not counts[1]:
            if index_uuid(es, INDEX_NAME) != target:
                raise SyncConflict("同步期间索引已切换，请重新执行全量同步")
            record_baseline(cursor, target, created)
        return counts


@csrf_exempt
@require_http_methods(["POST"])
def sync_data(request):
    try:
        indexed, failed = sync_passages()
    except SyncConflict as exc:
        return JsonResponse({"status": "error", "message": str(exc)}, status=409)
    except (ApiError, TransportError, pymysql.MySQLError, RefreshFailed):
        logger.exception("Could not synchronize Elasticsearch passages")
        return JsonResponse({"status": "error", "message": "段落索引同步失败"}, status=503)
    return JsonResponse({
        "status": "error" if failed else "success",
        "success": indexed, "failed": failed, "total": indexed + failed,
    }, status=502 if failed else 200)


@csrf_exempt
@require_http_methods(["POST"])
def sync_incremental_data(request):
    try:
        result = sync_incremental(es, INDEX_NAME)
    except SyncConflict as exc:
        return JsonResponse({"status": "error", "message": str(exc)}, status=409)
    except (ApiError, TransportError, pymysql.MySQLError, RefreshFailed):
        logger.exception("Could not synchronize Elasticsearch changes")
        return JsonResponse({"status": "error", "message": "增量同步失败，请重试"}, status=503)
    failed = result["failed"]
    return JsonResponse({
        "status": "error" if failed else "success",
        "total": result["success"] + failed, **result,
    }, status=502 if failed else 200)


@csrf_exempt
@require_http_methods(["POST"])
def search(request):
    """API端点：执行搜索并返回结果"""
    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"error": "无效的 JSON"}, status=400)
    if not isinstance(data, dict):
        return JsonResponse({"error": "无效的检索请求"}, status=400)
    search_type = data.get("search_type", "basic")
    query_text = data.get("query", "")
    filters = data.get("filters", {})
    handlers = {
        "basic": basic_search, "fulltext": fulltext_search, "fuzzy": fuzzy_search,
        "highlight": highlight_search, "variant": variant_search,
    }
    if not isinstance(search_type, str) or search_type not in handlers:
        return JsonResponse({"error": "不支持的搜索类型"}, status=400)
    if not isinstance(query_text, str) or not isinstance(filters, dict) or not query_text.strip():
        return JsonResponse({"error": "请输入有效的检索关键词"}, status=400)
    try:
        return JsonResponse(handlers[search_type](query_text.strip(), filters))
    except NotFoundError:
        return JsonResponse({"error": "Elasticsearch 段落索引尚未同步"}, status=503)
    except (ApiError, TransportError):
        logger.exception("Elasticsearch search failed")
        return JsonResponse({"error": "Elasticsearch 检索暂不可用"}, status=503)


@csrf_exempt
def basic_search(query, filters=None):
    """基本检索：精确匹配指定字段"""
    must_conditions = []

    # 如果没有查询词，返回所有文档
    if not query:
        must_conditions.append({
            "match_all": {}
        })
    else:
        # 添加主查询条件
        must_conditions.append({
            "multi_match": {
                "query": query,
                "fields": ["doc_title", "category_type", "doc_type",
                           "title_name", "full_text", "author_name"]
            }
        })

    # 添加过滤条件
    if filters:
        for field, value in filters.items():
            if value:
                if field in ['compilation_time', 'printing_time', 'publication_time'] and isinstance(value, dict):
                    must_conditions.append({
                        "range": {
                            field: {
                                "gte": value.get('from', ''),
                                "lte": value.get('to', '')
                            }
                        }
                    })
                else:
                    must_conditions.append({
                        "match": {
                            field: value
                        }
                    })

    # 构建查询
    query_body = {
        "query": {
            "bool": {
                "must": must_conditions
            }
        },
        "size": 100  # 限制返回结果数量
    }

    logger.debug(f"基本搜索查询：{json.dumps(query_body)}")

    # 执行查询
    response = es.search(index=INDEX_NAME, body=query_body)

    # 解析结果
    results = []
    for hit in response['hits']['hits']:
        source = hit['_source']
        results.append({
            "score": hit['_score'],
            "doc_id": source['doc_id'],
            "doc_title": source['doc_title'],
            "dynasty": source.get('dynasty', ''),
            "category_type": source['category_type'],
            "doc_type": source['doc_type'],
            "page_number": source['page_number'],
            "content_preview": source['full_text'][:200] + "..." if source['full_text'] and len(
                source['full_text']) > 200 else source['full_text']
        })

    return {
        "total": response['hits']['total']['value'],
        "results": results
    }

@csrf_exempt
def fulltext_search(query, filters=None):
    """全文检索：在所有文本字段中搜索"""
    must_conditions = []

    # 如果没有查询词，返回所有文档
    if not query:
        must_conditions.append({
            "match_all": {}
        })
    else:
        # 添加全文搜索条件
        must_conditions.append({
            "multi_match": {
                "query": query,
                "fields": ["doc_title", "category_type", "doc_type",
                           "title_name", "full_text", "author_name"],
                "type": "best_fields",
                "tie_breaker": 0.3
            }
        })

    # 添加过滤条件
    if filters:
        for field, value in filters.items():
            if value:
                if field in ['compilation_time', 'printing_time', 'publication_time'] and isinstance(value, dict):
                    must_conditions.append({
                        "range": {
                            field: {
                                "gte": value.get('from', ''),
                                "lte": value.get('to', '')
                            }
                        }
                    })
                else:
                    must_conditions.append({
                        "match": {
                            field: value
                        }
                    })

    # 构建查询
    query_body = {
        "query": {
            "bool": {
                "must": must_conditions
            }
        },
        "size": 100
    }

    logger.debug(f"全文搜索查询：{json.dumps(query_body)}")

    # 执行查询
    response = es.search(index=INDEX_NAME, body=query_body)

    # 解析结果
    results = []
    for hit in response['hits']['hits']:
        source = hit['_source']
        results.append({
            "score": hit['_score'],
            "doc_id": source['doc_id'],
            "doc_title": source['doc_title'],
            "dynasty": source.get('dynasty', ''),
            "category_type": source['category_type'],
            "doc_type": source['doc_type'],
            "page_number": source['page_number'],
            "content_preview": source['full_text'][:200] + "..." if source['full_text'] and len(
                source['full_text']) > 200 else source['full_text']
        })

    return {
        "total": response['hits']['total']['value'],
        "results": results
    }

@csrf_exempt
def fuzzy_search(query, filters=None):
    """模糊检索：使用模糊匹配和通配符搜索"""
    must_conditions = []

    # 如果没有查询词，返回所有文档
    if not query:
        must_conditions.append({
            "match_all": {}
        })
    else:
        # 添加模糊搜索条件
        should_conditions = [
            # 模糊匹配标题
            {
                "fuzzy": {
                    "doc_title": {
                        "value": query,
                        "fuzziness": "AUTO"
                    }
                }
            },
            # 模糊匹配全文
            {
                "fuzzy": {
                    "full_text": {
                        "value": query,
                        "fuzziness": "AUTO"
                    }
                }
            },
            # 模糊匹配标题字段
            {
                "fuzzy": {
                    "title_name": {
                        "value": query,
                        "fuzziness": "AUTO"
                    }
                }
            },
            # 通配符搜索
            {
                "wildcard": {
                    "doc_title": f"*{query}*"
                }
            },
            {
                "wildcard": {
                    "full_text": f"*{query}*"
                }
            }
        ]

        must_conditions.append({
            "bool": {
                "should": should_conditions,
                "minimum_should_match": 1
            }
        })

    # 添加过滤条件
    if filters:
        for field, value in filters.items():
            if value:
                if field in ['compilation_time', 'printing_time', 'publication_time'] and isinstance(value, dict):
                    must_conditions.append({
                        "range": {
                            field: {
                                "gte": value.get('from', ''),
                                "lte": value.get('to', '')
                            }
                        }
                    })
                else:
                    must_conditions.append({
                        "match": {
                            field: value
                        }
                    })

    # 构建查询
    query_body = {
        "query": {
            "bool": {
                "must": must_conditions
            }
        },
        "size": 100
    }

    logger.debug(f"模糊搜索查询：{json.dumps(query_body)}")

    # 执行查询
    response = es.search(index=INDEX_NAME, body=query_body)

    # 解析结果
    results = []
    for hit in response['hits']['hits']:
        source = hit['_source']
        results.append({
            "score": hit['_score'],
            "doc_id": source['doc_id'],
            "doc_title": source['doc_title'],
            "dynasty": source.get('dynasty', ''),
            "category_type": source['category_type'],
            "doc_type": source['doc_type'],
            "page_number": source['page_number'],
            "content_preview": source['full_text'][:200] + "..." if source['full_text'] and len(
                source['full_text']) > 200 else source['full_text']
        })

    return {
        "total": response['hits']['total']['value'],
        "results": results
    }

@csrf_exempt
def highlight_search(query, filters=None):
    """高亮检索：返回带高亮标记的搜索结果"""
    must_conditions = []

    # 如果没有查询词，返回所有文档
    if not query:
        must_conditions.append({
            "match_all": {}
        })
    else:
        # 添加搜索条件
        must_conditions.append({
            "multi_match": {
                "query": query,
                "fields": ["doc_title", "category_type", "doc_type",
                           "title_name", "full_text", "author_name"],
            }
        })

    # 添加过滤条件
    if filters:
        for field, value in filters.items():
            if value:
                if field in ['compilation_time', 'printing_time', 'publication_time'] and isinstance(value, dict):
                    must_conditions.append({
                        "range": {
                            field: {
                                "gte": value.get('from', ''),
                                "lte": value.get('to', '')
                            }
                        }
                    })
                else:
                    must_conditions.append({
                        "match": {
                            field: value
                        }
                    })

    # 构建查询
    query_body = {
        "query": {
            "bool": {
                "must": must_conditions
            }
        },
        "highlight": {
            "pre_tags": ["<em class='highlight'>"],
            "post_tags": ["</em>"],
            "fields": {
                "doc_title": {},
                "title_name": {},
                "full_text": {
                    "fragment_size": 150,
                    "number_of_fragments": 3
                },
                "author_name": {}
            }
        },
        "size": 100
    }

    logger.debug(f"高亮搜索查询：{json.dumps(query_body)}")

    # 执行查询
    response = es.search(index=INDEX_NAME, body=query_body)

    # 解析结果
    results = []
    for hit in response['hits']['hits']:
        source = hit['_source']
        highlight = hit.get('highlight', {})

        # 获取高亮字段，如果没有高亮则使用原始内容
        title_highlight = highlight.get('doc_title', [source['doc_title']])[0] if source[
            'doc_title'] else ""
        content_highlight = " ... ".join(highlight.get('full_text', [])) if 'full_text' in highlight else (
            source['full_text'][:200] + "..." if source['full_text'] and len(source['full_text']) > 200 else source[
                'full_text'])

        results.append({
            "score": hit['_score'],
            "doc_id": source['doc_id'],
            "doc_title": title_highlight,
            "dynasty": source.get('dynasty', ''),
            "category_type": source['category_type'],
            "doc_type": source['doc_type'],
            "page_number": source['page_number'],
            "content_preview": content_highlight,
            "has_highlight": bool(highlight)
        })

    return {
        "total": response['hits']['total']['value'],
        "results": results
    }

@csrf_exempt
def variant_search(query, filters=None):
    """异文检索：查找可能是异文的内容，包含高亮功能"""
    must_conditions = []

    if not query:
        return {
            "total": 0,
            "results": [],
            "error": "异文检索需要输入查询词"
        }

    # 对于异文检索，设计智能查询策略
    # 1. 精确词组查询 - 寻找完全匹配的短语
    # 2. 模糊匹配 - 寻找相似但不完全相同的文本
    # 3. 同义词扩展 - 使用ES的同义词功能

    should_conditions = [
        # 精确短语匹配
        {
            "match_phrase": {
                "full_text": {
                    "query": query,
                    "slop": 0,  # 不允许词条之间有间隔
                    "boost": 10  # 提高精确匹配的权重
                }
            }
        },
        # 近似短语匹配
        {
            "match_phrase": {
                "full_text": {
                    "query": query,
                    "slop": 2,  # 允许词条之间有少量间隔
                    "boost": 5
                }
            }
        },
        # 标准匹配 - 允许词条出现在文档中的任何位置
        {
            "match": {
                "full_text": {
                    "query": query,
                    "minimum_should_match": "75%",
                    "boost": 1
                }
            }
        },
        # 对于较短的查询词，使用模糊匹配找出可能的异文
        {
            "fuzzy": {
                "full_text": {
                    "value": query,
                    "fuzziness": "AUTO",
                    "boost": 0.5
                }
            }
        }
    ]

    must_conditions.append({
        "bool": {
            "should": should_conditions,
            "minimum_should_match": 1
        }
    })

    filter_fields = {
        "category_type": "category_type",
        "specific_category": "doc_specific_category",
        "doc_specific_category": "doc_specific_category",
        "document_type": "doc_style",
        "doc_style": "doc_style",
        "dynasty": "dynasty",
    }
    filter_conditions = []
    for field, value in (filters or {}).items():
        if field not in filter_fields or value is None or value == "":
            continue
        if field == "category_type":
            value = {"true": 1, "false": 0}.get(str(value).lower(), value)
        filter_conditions.append({"term": {filter_fields[field]: value}})
    for field in ("compilation_time", "printing_time", "publication_time"):
        bounds = (filters or {}).get(field)
        if isinstance(bounds, dict):
            limits = {
                operator: bounds[key]
                for operator, key in (("gte", "from"), ("lte", "to"))
                if bounds.get(key)
            }
            if limits:
                filter_conditions.append({"range": {field: limits}})

    # 构建查询
    response = es.search(index=INDEX_NAME, body={
        "query": {"bool": {"must": must_conditions, "filter": filter_conditions}},
        "highlight": {
            "encoder": "html",
            "pre_tags": ["<em class='highlight'>"],
            "post_tags": ["</em>"],
            "fields": {"full_text": {"fragment_size": 200, "number_of_fragments": 1}},
        },
        "size": 100,
    })

    results = []
    show_context = (filters or {}).get("show_context", True)
    for hit in response["hits"]["hits"]:
        source = hit["_source"]
        highlight = hit.get("highlight", {}).get("full_text", [])
        full_text = source.get("full_text") or ""
        variant_text = " … ".join(highlight) if highlight else escape(
            extract_similar_text(full_text, query, context_size=50 if show_context else 0)
        )
        preview = variant_text or escape(full_text[:200])
        results.append({
            "score": hit["_score"],
            "doc_id": source["doc_id"],
            "doc_title": source["doc_title"],
            "dynasty": source.get("dynasty"),
            "category_type": source.get("category_type"),
            "doc_type": source.get("doc_type"),
            "doc_specific_category": source.get("doc_specific_category"),
            "doc_theme": source.get("doc_theme"),
            "page_number": source.get("page_number"),
            "page_type": source.get("page_type"),
            "title_id": source.get("title_id"),
            "full_text_id": source.get("full_text_id"),
            "fulltext_id": source.get("full_text_id"),
            "author_name": source.get("author_name"),
            "content_preview": preview if show_context else variant_text,
            "variant_text": variant_text,
            "has_highlight": bool(highlight),
            "sentence": variant_text,
        })
    return {"total": response["hits"]["total"]["value"], "results": results}


@csrf_exempt
def extract_similar_text(full_text, query, context_size=50):
    """从全文中提取与查询最相似的片段"""
    if not full_text or not query:
        return ""

    # 简单实现：查找包含查询中词语最多的文本片段
    # 在实际应用中，可能需要更复杂的算法来找到最相似的文本

    # 将查询和全文分词
    query_chars = set(query)

    max_similarity = 0
    best_match = ""
    best_start = 0

    # 滑动窗口查找最相似片段
    window_size = min(len(query) * 2, len(full_text))
    for i in range(0, len(full_text) - window_size + 1):
        window = full_text[i:i + window_size]
        window_chars = set(window)

        # 计算相似度（简化为字符重叠数量）
        similarity = len(query_chars.intersection(window_chars)) / len(query_chars)

        if similarity > max_similarity:
            max_similarity = similarity
            best_match = window
            best_start = i

    # 如果找到匹配并且要显示上下文
    if best_match and context_size > 0:
        # 扩展上下文
        start = max(0, best_start - context_size)
        end = min(len(full_text), best_start + window_size + context_size)
        context = full_text[start:end]
        return context

    return best_match


# 重新索引API
@csrf_exempt
@require_http_methods(["POST"])
def reindex(request):
    """重新创建索引并同步数据"""
    try:
        _, failed = sync_passages()
        if failed:
            return JsonResponse({"success": False, "error": "部分段落同步失败"}, status=502)

        return JsonResponse({
            "success": True,
            "message": "重新索引完成"
        })
    except Exception as e:
        logger.error(f"重新索引失败: {e}")
        return JsonResponse({"success": False, "error": str(e)}, status=500)


@csrf_exempt
@require_http_methods(["POST"])
def api_sync_data(request):
    """API端点：同步数据到ES"""
    try:
        data = json.loads(request.body)
        sync_type = data.get('type', 'incremental') if data else 'incremental'

        if sync_type == 'full':
            success = sync_data(request)
        else:
            success = sync_incremental_data(request)

        if success.status_code != 200:
            return success
        if success:
            conn = connect_db()
            with conn.cursor() as cursor:
                cursor.execute("SELECT COUNT(*) FROM documents")
                mysql_count = cursor.fetchone()[0]

                es_stats = es.count(index=INDEX_NAME)
                es_count = es_stats["count"]

            conn.close()

            return JsonResponse({
                "success": True,
                "message": f"数据同步成功，MySQL有{mysql_count}个文档，ES索引有{es_count}个文档",
                "mysql_count": mysql_count,
                "es_count": es_count
            })
        else:
            return JsonResponse({
                "success": False,
                "message": "数据同步失败，请查看服务器日志"
            }, status=500)
    except Exception as e:
        logger.error(f"同步数据API调用失败: {e}")
        return JsonResponse({
            "success": False,
            "error": str(e)
        }, status=500)


@require_http_methods(["GET"])
def get_database_info(request):
    """获取数据库信息"""
    conn = None
    try:
        conn = connect_db()
        info = {}

        with conn.cursor() as cursor:
            tables = ['documents', 'pages', 'full_text_1', 'titles', 'authors', 'users', 'bookmarks']
            for table in tables:
                cursor.execute(f"SELECT COUNT(*) FROM {table}")
                info[f"{table}_count"] = cursor.fetchone()[0]

            cursor.execute("""
                SELECT COUNT(*) FROM documents d
                WHERE NOT EXISTS (SELECT 1 FROM pages p WHERE p.doc_id = d.doc_id)
            """)
            info["documents_without_pages"] = cursor.fetchone()[0]

            cursor.execute("""
                SELECT COUNT(*) FROM pages p
                WHERE p.full_text_id_list IS NULL
            """)
            info["pages_without_fulltext"] = cursor.fetchone()[0]

            try:
                es_stats = es.count(index=INDEX_NAME)
                info["es_doc_count"] = es_stats["count"]
            except:
                info["es_doc_count"] = 0

        return JsonResponse({"success": True, "info": info})
    except Exception as e:
        logger.error(f"获取数据库信息失败: {e}")
        return JsonResponse({"success": False, "error": str(e)}, status=500)
    finally:
        if conn:
            conn.close()

@csrf_exempt
@require_http_methods(["POST"])
def api_variant_search(request):
    """异文检索专用API端点"""
    try:
        data = json.loads(request.body)
        query_text = data.get('query', '')
        filters = data.get('filters', {})

        if not query_text:
            return JsonResponse({
                "success": False,
                "error": "异文检索需要输入查询词"
            }, status=400)

        results = variant_search(query_text, filters)

        return JsonResponse({
            "success": True,
            "total": results['total'],
            "results": results['results']
        })
    except Exception as e:
        logger.error(f"异文检索出错: {e}")
        return JsonResponse({"success": False, "error": str(e)}, status=500)

# 提供高亮检索的专用API端点
@csrf_exempt
@require_http_methods(["POST"])
def api_highlight_search(request):
    """高亮检索专用API端点"""
    try:
        data = json.loads(request.body)
        query_text = data.get('query', '')
        filters = data.get('filters', {})

        results = highlight_search(query_text, filters)

        return JsonResponse({
            "success": True,
            "total": results['total'],
            "results": results['results']
        })
    except Exception as e:
        logger.error(f"高亮检索出错: {e}")
        return JsonResponse({"success": False, "error": str(e)}, status=500)

# 文档详情API端点
@csrf_exempt
@require_http_methods(["GET"])
def index_all(request):
    """重新创建索引并同步所有数据"""
    try:
        _, failed = sync_passages()
        if failed:
            return JsonResponse({"success": False, "error": "部分段落同步失败"}, status=502)

        # 获取文档计数
        es_stats = es.count(index=INDEX_NAME)
        es_count = es_stats["count"]

        conn = connect_db()
        with conn.cursor() as cursor:
            cursor.execute("SELECT COUNT(*) FROM documents")
            mysql_count = cursor.fetchone()[0]
        conn.close()

        return JsonResponse({
            "success": True,
            "message": "所有数据索引完成",
            "mysql_count": mysql_count,
            "es_count": es_count
        })
    except Exception as e:
        logger.error(f"索引所有数据失败: {e}")
        return JsonResponse({"success": False, "error": str(e)}, status=500)

@csrf_exempt
@require_http_methods(["GET"])
def view_index_data(request):
    """查看索引中的数据"""
    try:
        size = request.GET.get('size', 10)
        from_pos = request.GET.get('from', 0)

        # 验证参数
        try:
            size = int(size)
            from_pos = int(from_pos)
            if size < 1 or size > 100:
                size = 10
            if from_pos < 0:
                from_pos = 0
        except ValueError:
            size = 10
            from_pos = 0

        query = {
            "query": {"match_all": {}},
            "from": from_pos,
            "size": size,
            "sort": [{"doc_id": {"order": "asc"}}]  # 按doc_id排序
        }

        results = es.search(index=INDEX_NAME, body=query)

        # 格式化返回数据
        documents = []
        for hit in results['hits']['hits']:
            doc = hit['_source']
            # 简化全文内容显示
            if 'full_text' in doc and len(doc['full_text']) > 100:
                doc['full_text'] = doc['full_text'][:100] + "..."
            documents.append(doc)

        return JsonResponse({
            "success": True,
            "total": results['hits']['total']['value'],
            "from": from_pos,
            "size": size,
            "documents": documents
        })
    except Exception as e:
        logger.error(f"查看索引数据失败: {e}")
        return JsonResponse({"success": False, "error": str(e)}, status=500)

# 添加一个直接同步指定文档的API
@csrf_exempt
@require_http_methods(["POST"])
def sync_single_document(request, doc_id):
    """按段落同步单本书籍。"""
    try:
        indexed, failed = sync_passages(doc_id)
    except SyncConflict as exc:
        return JsonResponse({"success": False, "error": str(exc)}, status=409)
    except (ApiError, TransportError, pymysql.MySQLError, RefreshFailed):
        logger.exception("Could not synchronize document %s", doc_id)
        return JsonResponse({"success": False, "error": "段落索引同步失败"}, status=503)
    if failed:
        return JsonResponse({"success": False, "error": "部分段落同步失败"}, status=502)
    if not indexed:
        return JsonResponse({"success": False, "error": "文档不存在"}, status=404)
    return JsonResponse({"success": True, "document_id": doc_id, "indexed": indexed})


def init():
    _, failed = sync_passages()
    if failed:
        raise RuntimeError("部分段落同步失败")


@csrf_exempt
def initialize(request):
    if request.method == 'GET':
        init()
        return JsonResponse({"success": True, "message": "初始化完成"})

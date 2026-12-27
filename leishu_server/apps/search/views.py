import json
import logging
from contextlib import closing
from html import escape
import re
import pymysql
from django.http import HttpResponse, JsonResponse
from django.db import connection
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from collections import defaultdict
from utils.database import connect_db

def get_mysql_connection():
    return connect_db(cursorclass=pymysql.cursors.DictCursor)  # 使用字典游标返回结果

def enrich_results_with_missing_info(conn, results):
    metadata = {}
    pages = {}
    for row in results:
        doc_id, title_id = row["doc_id"], row.get("title_id")
        key = (doc_id, title_id)
        if key not in metadata:
            metadata[key] = fetch_extra_fields(conn, doc_id, title_id)
        extra = metadata[key]
        for field in ("title_name", "author_name", "author_org", "full_text"):
            if field not in row:
                row[field] = extra.get(field)
        if row.get("full_text_id") and row.get("page_number") is not None:
            page_key = (doc_id, row["page_number"], row.get("page_type"), title_id)
            if page_key not in pages:
                with conn.cursor() as cursor:
                    cursor.execute("""
                        SELECT page_id FROM pages
                        WHERE doc_id = %s AND page_number = %s AND page_type = %s
                        ORDER BY (title_id <=> %s) DESC, page_id
                        LIMIT 1
                    """, page_key)
                    pages[page_key] = (cursor.fetchone() or {}).get("page_id")
            row["page_id"] = pages[page_key]
        else:
            row["page_id"] = extra.get("page_id")
    return results


def fetch_extra_fields(conn, doc_id, title_id=None):
    """
    根据 doc_id（和可选 title_id）补全代表字段：
    - title_name：最多两个，自动加"等"
    - author_name / author_org：最多两个，自动加"等"
    - full_text：从 title_id 开始查找最近的 full_text，不行则回退到 doc_id
    - page_id：通过page_number和doc_id获取对应的page_id
    """
    enriched = {}

    def get_nearest_text_by_title_id(cursor, title_id):
        cursor.execute("""
            SELECT full_text, page_number, page_type
            FROM full_text_1
            WHERE title_id = %s
            ORDER BY full_text_order ASC
            LIMIT 1
        """, (title_id,))
        row = cursor.fetchone()
        if row and row["full_text"]:
            # 获取page_id
            page_number = row.get("page_number")
            page_type = row.get("page_type")
            if page_number:
                cursor.execute("""
                    SELECT page_id
                    FROM pages
                    WHERE doc_id = %s AND page_number = %s AND page_type = %s
                    LIMIT 1
                """, (doc_id, page_number, page_type))
                page_row = cursor.fetchone()
                enriched["page_id"] = page_row["page_id"] if page_row else None

            return row["full_text"][:100] + "···"  # 截取前100字作为预览文本

        # 递归向下查找子标题的全文
        cursor.execute("SELECT title_id FROM titles WHERE parent_id = %s", (title_id,))
        children = cursor.fetchall()
        for child in children:
            text = get_nearest_text_by_title_id(cursor, child["title_id"])
            if text:
                return text
        return None  # 没有找到可用的全文

    with conn.cursor() as cursor:
        # 获取标题（title_name）
        cursor.execute("SELECT title_name FROM titles WHERE doc_id = %s LIMIT 2", (doc_id,))
        rows = cursor.fetchall()
        if rows:
            title = rows[0]["title_name"]
            if title and len(rows) > 1:
                title += " 等"  # 超过一个标题则添加"等"
            enriched["title_name"] = title
        else:
            enriched["title_name"] = None

        # 获取作者信息（最多两个）
        cursor.execute("""
            SELECT a.author_name, a.author_org
            FROM authors a
            JOIN document_author_links dal ON dal.author_id = a.author_id
            WHERE dal.doc_id = %s
            LIMIT 2
        """, (doc_id,))
        rows = cursor.fetchall()
        if rows:
            name = rows[0]["author_name"]
            if name and len(rows) > 1:
                name += " 等"  # 超过一个作者则添加"等"
            enriched["author_name"] = name
            enriched["author_org"] = rows[0]["author_org"]
        else:
            enriched["author_name"] = None
            enriched["author_org"] = None

        # 获取全文（full_text）：优先根据 title_id 查找，若无则 fallback 到 doc_id
        if title_id:
            text = get_nearest_text_by_title_id(cursor, title_id)
            if text:
                enriched["full_text"] = text
            else:
                cursor.execute("""
                    SELECT full_text, page_number, page_type
                    FROM full_text_1
                    WHERE doc_id = %s
                    ORDER BY full_text_order ASC
                    LIMIT 1
                """, (doc_id,))
                row = cursor.fetchone()
                enriched["full_text"] = row["full_text"][:100] + "···" if row and row["full_text"] else None

                # 获取page_id
                if row and row.get("page_number"):
                    cursor.execute("""
                        SELECT page_id
                        FROM pages
                        WHERE doc_id = %s AND page_number = %s AND page_type = %s
                        LIMIT 1
                    """, (doc_id, row["page_number"], row["page_type"]))
                    page_row = cursor.fetchone()
                    enriched["page_id"] = page_row["page_id"] if page_row else None
        else:
            cursor.execute("""
                SELECT full_text, page_number, page_type
                FROM full_text_1
                WHERE doc_id = %s
                ORDER BY full_text_order ASC
                LIMIT 1
            """, (doc_id,))
            row = cursor.fetchone()
            enriched["full_text"] = row["full_text"][:100] + "···" if row and row["full_text"] else None

            # 获取page_id
            if row and row.get("page_number"):
                cursor.execute("""
                    SELECT page_id
                    FROM pages
                    WHERE doc_id = %s AND page_number = %s AND page_type = %s
                    LIMIT 1
                """, (doc_id, row["page_number"], row["page_type"]))
                page_row = cursor.fetchone()
                enriched["page_id"] = page_row["page_id"] if page_row else None

    return enriched

logger = logging.getLogger(__name__)

FIELD_MAP = {
    "literature": "doc_title",
    "author": "author_name",
    "title": "title_name",
    "full_text": "full_text",
}
SEARCH_COLUMNS = {
    "doc_title": "d.doc_title",
    "author_name": "a.author_name",
    "author_org": "a.author_org",
    "title_name": "t.title_name",
    "full_text": "f.full_text",
}
FILTER_COLUMNS = {
    "category_type": "category_type",
    "specific_category": "doc_specific_category",
    "document_type": "doc_style",
    "doc_specific_category": "doc_specific_category",
    "doc_style": "doc_style",
    "dynasty": "dynasty",
}
OPERATORS = {"AND", "OR", "NOT"}


def search_condition(field, keyword, operator="AND", option="精确"):
    if not all(isinstance(value, str) for value in (field, keyword, operator, option)):
        raise ValueError("检索条件格式无效")
    column = FIELD_MAP.get(field, field)
    if column not in SEARCH_COLUMNS and column != "all_fields":
        raise ValueError("不支持的检索字段")
    operator = operator.strip().upper() or "AND"
    if operator not in OPERATORS or option not in ("精确", "模糊"):
        raise ValueError("不支持的逻辑运算符或搜索选项")
    return column, keyword.strip(), operator, option


def match_keyword(column, keyword, option):
    if option == "模糊":
        return f"MATCH({column}) AGAINST(%s IN NATURAL LANGUAGE MODE)", [keyword]

    groups = re.split(r"\s+OR\s+", keyword, flags=re.IGNORECASE)
    alternatives, params = [], []
    for group in groups:
        terms, negated = [], False
        for token in group.replace("。", " ").replace('"', " ").split():
            operator = token.upper()
            if operator == "NOT":
                negated = True
            elif operator != "AND":
                terms.append((token, negated))
                negated = False

        # 单字无法由双字 ngram 索引召回，使用字面子串匹配。
        clauses = []
        phrases = []
        for token, negated in terms:
            if len(token) == 1:
                clauses.append(f"{'NOT ' if negated else ''}(LOCATE(%s, {column}) > 0)")
                params.append(token)
            else:
                phrases.append(f'{"-" if negated else "+"}"{token}"')
        if phrases:
            clauses.append(f"MATCH({column}) AGAINST(%s IN BOOLEAN MODE)")
            params.append(" ".join(phrases))
        if clauses:
            alternatives.append("(" + " AND ".join(clauses) + ")")
    return " OR ".join(alternatives) or "0", params


def build_search_sql(conditions, filters, limit):
    groups, block, block_columns, params = [], [], set(), []
    for column, keyword, operator, option in conditions:
        if operator == "OR" and block:
            groups.append((block, block_columns))
            block, block_columns = [], set()
        fields = SEARCH_COLUMNS.values() if column == "all_fields" else [SEARCH_COLUMNS[column]]
        matches = []
        for field in fields:
            clause, values = match_keyword(field, keyword, option)
            matches.append(f"({clause})")
            params.extend(values)
        match = " OR ".join(matches)
        if operator == "NOT":
            block.append(f"NOT COALESCE(({match}), 0)")
        else:
            block.append(f"({match})")
            block_columns.add(column)
    groups.append((block, block_columns))

    for group, fields in groups:
        if {"title_name", "full_text"} <= fields:
            group.append("t.title_id = f.title_id")

    columns = {column for column, _, _, _ in conditions}
    if "all_fields" in columns:
        columns.update(SEARCH_COLUMNS)
    select = ["d.*"]
    joins = []
    order = ["d.doc_id"]
    authors = {"author_name", "author_org"}
    if columns & authors:
        select.extend(("a.author_name", "a.author_org"))
        join = "JOIN" if all(fields & authors for _, fields in groups) else "LEFT JOIN"
        joins.extend((
            f"{join} document_author_links dal ON dal.doc_id = d.doc_id",
            f"{join} authors a ON a.author_id = dal.author_id",
        ))
        order.append("a.author_name")
    if "title_name" in columns:
        select.append("t.title_name")
        join = "JOIN" if all("title_name" in fields for _, fields in groups) else "LEFT JOIN"
        joins.append(f"{join} titles t ON t.doc_id = d.doc_id")
        if "full_text" not in columns:
            select.append("t.title_id")
            order.append("t.title_id")
    if "full_text" in columns:
        select.append("f.*")
        join = "JOIN" if all("full_text" in fields for _, fields in groups) else "LEFT JOIN"
        joins.append(f"{join} full_text_1 f ON f.doc_id = d.doc_id")
        order.append("f.full_text_id")

    where = ["(" + " OR ".join("(" + " AND ".join(group) + ")" for group, _ in groups) + ")"]
    for name, column in FILTER_COLUMNS.items():
        value = filters.get(name)
        if value is None or value == "":
            continue
        if column == "category_type":
            values = {"true": 1, "false": 0, "1": 1, "0": 0}
            normalized = str(value).lower()
            if normalized not in values:
                raise ValueError("无效的类书分类")
            value = values[normalized]
        elif not isinstance(value, str):
            raise ValueError("无效的筛选条件")
        where.append(f"d.{column} = %s")
        params.append(value)

    distinct = "DISTINCT " if columns & {"author_name", "author_org", "title_name"} else ""
    doc_ids = filters.get("doc_ids")
    if doc_ids is not None:
        if not isinstance(doc_ids, list) or not 1 <= len(doc_ids) <= 100 or any(
            type(doc_id) is not int or doc_id < 1 for doc_id in doc_ids
        ):
            raise ValueError("无效的结果范围")
        where.append(f"d.doc_id IN ({', '.join(['%s'] * len(doc_ids))})")
        params.extend(doc_ids)

    sql = (
        f"SELECT {distinct}{', '.join(select)} FROM documents d {' '.join(joins)} "
        f"WHERE {' AND '.join(where)} ORDER BY {', '.join(order)} LIMIT %s"
    )
    return sql, [*params, limit]


def find_matches(conn, conditions, filters, limit):
    sql, params = build_search_sql(conditions, filters, limit)
    with conn.cursor() as cursor:
        cursor.execute(sql, params)
        return list(cursor.fetchall())


def highlight_results(results, conditions):
    highlights = defaultdict(set)
    for column, keyword, operator, _ in conditions:
        if operator == "NOT":
            continue
        chars = re.findall(r"[\u3400-\u9fff]", keyword)
        for field in SEARCH_COLUMNS if column == "all_fields" else (column,):
            highlights[field].update(chars)
    for field, chars in highlights.items():
        if not chars:
            continue
        pattern = re.compile("[" + re.escape("".join(sorted(chars))) + "]+")
        for row in results:
            if row.get(field):
                row[field] = pattern.sub(
                    lambda match: '<span class="highlight">' + match[0] + "</span>", escape(row[field])
                )


def perform_search(conditions, filters):
    with closing(get_mysql_connection()) as conn:
        if len(conditions) == 1 and conditions[0][0] == "all_fields":
            _, keyword, _, option = conditions[0]
            metadata = {}
            for field in SEARCH_COLUMNS:
                if field == "full_text":
                    continue
                for result in find_matches(conn, [(field, keyword, "AND", option)], filters, 5):
                    metadata.setdefault(result["doc_id"], result)
            results = [metadata[doc_id] for doc_id in sorted(metadata)[:5]]
            results.extend(find_matches(conn, [("full_text", keyword, "AND", option)], filters, 5))
        else:
            results = find_matches(conn, conditions, filters, 100)
        enrich_results_with_missing_info(conn, results)
        highlight_results(results, conditions)
        return {"total": len(results), "results": results}


def search_response(request, advanced=False):
    try:
        data = json.loads(request.body)
        if not isinstance(data, dict) or not isinstance(data.get("filters", {}), dict):
            raise ValueError("检索请求格式无效")
        if advanced:
            queries = data.get("queries", [])
            if not isinstance(queries, list) or any(not isinstance(item, dict) for item in queries):
                raise ValueError("高级检索条件格式无效")
            conditions = [
                search_condition(item.get("field", ""), item.get("value", ""),
                                 item.get("operator", "AND"), item.get("search_option", "精确"))
                for item in queries
            ]
        else:
            conditions = [search_condition(data.get("search_field", "all_fields"), data.get("query", ""),
                                           option=data.get("search_option", "精确"))]
        conditions = [condition for condition in conditions if condition[1]]
        if not conditions:
            raise ValueError("请输入检索关键词")
        column, keyword, _, option = conditions[0]
        conditions[0] = (column, keyword, "AND", option)
        return JsonResponse(perform_search(conditions, data.get("filters", {})))
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"error": "无效的 JSON"}, status=400)
    except ValueError as error:
        return JsonResponse({"error": str(error)}, status=400)
    except pymysql.MySQLError:
        logger.exception("MySQL search failed")
        return JsonResponse({"error": "MySQL 检索暂不可用，请稍后重试"}, status=503)


@csrf_exempt
@require_http_methods(["POST"])
def basic_search(request):
    return search_response(request)


@csrf_exempt
@require_http_methods(["POST"])
def advanced_search(request):
    return search_response(request, advanced=True)


# 其他视图函数（保留原有的其他视图函数）
def search(request):
    return render(request, 'search/search.html')

def search_results(request):
    return render(request, 'search/search_results.html')

def advanced_search_page(request):
    return render(request, 'search/advanced_search.html')

def screen(request):  # 筛选搜索结果
    fliter = request.POST.get('fliter', '')  # 过滤条件 checkbox
    sort_keys = request.POST.get('sort_keys', '')  # 排序条件

    return HttpResponse('fliter: %s, sort_keys: %s' % (fliter, sort_keys))

def highlight_text(text, chars):
    text = escape(text)
    if not chars:
        return text
    pattern = re.compile("[" + re.escape("".join(chars)) + "]+")
    return pattern.sub(lambda match: '<span class="highlight">' + match[0] + "</span>", text)


@csrf_exempt
@require_http_methods(['POST'])
def similar_search_milvus(request):
    """异文检索-milvus：使用向量数据库进行相似文本检索"""
    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({'error': '无效的JSON格式'}, status=400)

    query_text = data.get('query', '')
    filters = data.get('filters', {})  # 获取过滤条件

    # 打印输入的查询信息和过滤条件
    print("接收到的异文检索信息:")
    print(f"查询文本: {query_text}")
    print(f"过滤条件: {filters}")

    if not query_text:
        return JsonResponse({'error': '请输入检索文本'}, status=400)

    # 显示Python环境和库信息
    import sys
    import os
    try:
        import pip
        installed_packages = sorted(["%s==%s" % (i.key, i.version) for i in pip.get_installed_distributions()])
    except:
        try:
            import pkg_resources
            installed_packages = sorted(["%s==%s" % (i.key, i.version) for i in pkg_resources.working_set])
        except:
            installed_packages = ["无法获取已安装的包信息"]

    python_info = {
        "python_version": sys.version,
        "python_path": sys.executable,
        "sys_path": sys.path,
        "current_dir": os.getcwd(),
        "env_vars": {k: v for k, v in os.environ.items() if 'PATH' in k or 'PYTHON' in k}
    }

    # 导入可选依赖，如果不存在则使用模拟结果
    try:
        import numpy as np
    except ImportError as e:
        return JsonResponse({
            'total': 1,
            'query': query_text,
            'results': [{
                'document_title': "依赖错误",
                'title_name': "缺少依赖库",
                'sentence': f"服务器未安装numpy库，请联系管理员安装依赖：pip install numpy pymilvus sentence-transformers\n错误详情: {str(e)}\n环境信息: Python {sys.version} 位于 {sys.executable}",
                'similarity': 0.0,
                'text_type': "错误"
            }]
        })

    try:
        from pymilvus import connections, Collection
    except ImportError as e:
        return JsonResponse({
            'total': 1,
            'query': query_text,
            'results': [{
                'document_title': "依赖错误",
                'title_name': "缺少依赖库",
                'sentence': f"服务器未安装pymilvus库，请联系管理员安装依赖：pip install pymilvus\n错误详情: {str(e)}",
                'similarity': 0.0,
                'text_type': "错误"
            }]
        })

    # 加载模型
    try:
        try:
            from sentence_transformers import models, SentenceTransformer

            # 修改为本地模型路径,请替换你的存放地址
            local_model_path = "C://Users//14298//Desktop//bert-ancient-chinese"
            # 直接加载本地模型
            word_embedding_model = models.Transformer(local_model_path)
            pooling_model = models.Pooling(
                word_embedding_model.get_word_embedding_dimension(),
                pooling_mode_mean_tokens=True
            )
            model = SentenceTransformer(modules=[word_embedding_model, pooling_model])
        except ImportError as e:
            error_msg = str(e)
            # 检查是否是HTTPError导入问题
            if "HTTPError" in error_msg and "requests" in error_msg:
                # 尝试修复requests问题
                import subprocess
                subprocess.run([sys.executable, "-m", "pip", "install", "--upgrade", "requests"], capture_output=True)
                # 再次尝试导入
                from sentence_transformers import models, SentenceTransformer
                model_name = "Jihuai/bert-ancient-chinese"
                word_embedding_model = models.Transformer(model_name)
                pooling_model = models.Pooling(
                    word_embedding_model.get_word_embedding_dimension(),
                    pooling_mode_mean_tokens=True
                )
                model = SentenceTransformer(modules=[word_embedding_model, pooling_model])
            else:
                raise
    except Exception as e:
        return JsonResponse({
            'total': 1,
            'query': query_text,
            'results': [{
                'document_title': "模型加载错误",
                'title_name': "模型初始化失败",
                'sentence': f"无法加载模型: {str(e)}\n\n这可能是由于网络问题无法从HuggingFace下载模型，或者本地模型缓存损坏。",
                'similarity': 0.0,
                'text_type': "错误"
            }]
        })

    MILVUS_CONFIG = {
        "host": "localhost",
        "port": "19530"
    }

    # MySQL连接
    try:
        db_connection = connect_db()
        cursor = db_connection.cursor()
    except Exception as e:
        return JsonResponse({
            'total': 1,
            'query': query_text,
            'results': [{
                'document_title': "数据库连接错误",
                'title_name': "MySQL连接失败",
                'sentence': f"无法连接到MySQL数据库: {str(e)}",
                'similarity': 0.0,
                'text_type': "错误"
            }]
        })

    # Milvus连接
    try:
        connections.connect("default", **MILVUS_CONFIG)
    except Exception as e:
        # 关闭MySQL连接
        try:
            db_connection.close()
        except:
            pass

        return JsonResponse({
            'total': 1,
            'query': query_text,
            'results': [{
                'document_title': "向量数据库连接错误",
                'title_name': "Milvus连接失败",
                'sentence': f"无法连接到Milvus向量数据库: {str(e)}，请确保Milvus服务已启动。",
                'similarity': 0.0,
                'text_type': "错误"
            }]
        })

    # 工具函数
    def normalize_vector(vector):
        norm = np.linalg.norm(vector)
        return (vector / norm).tolist() if norm != 0 else vector

    def count_sentences(text):
        return text.count("。") + text.count("，")

    def get_collection_by_sentence_count(sentence_count):
        collections_map = {
        0: "yongle_1",
        1: "yongle_2",
        2: "yongle_3",
        3: "yongle_4"
        }

        return collections_map.get(sentence_count)

    # 执行相似检索
    result_list = []

    # 5.4 崔元皙添加的函数
    def to_boolean_query(text):
        fragments = re.split(r"[。]", text)
        tokens = [frag.strip().replace("　", "") for frag in fragments if frag.strip()]
        return " ".join(f"+{token}" for token in tokens)

    boolean_user_input = to_boolean_query(query_text) # 5.4 崔元皙添加

    try:
        user_query_fulltext_id = get_fulltext_id_from_mysql(cursor, query_text)
        sentence_count = count_sentences(query_text)
        collection_name = get_collection_by_sentence_count(sentence_count)

        if collection_name is None:
            return JsonResponse({
                'total': 1,
                'query': query_text,
                'results': [{
                    'document_title': "不支持的查询",
                    'title_name': "句子数量错误",
                    'sentence': f"请按照正确格式输入句子，标点符号最多有三个",
                    'similarity': 0.0,
                    'text_type': "错误"
                }]
            })

        try:
            collection = Collection(collection_name)
            collection.load()
        except Exception as e:
            return JsonResponse({
                'total': 1,
                'query': query_text,
                'results': [{
                    'document_title': "集合加载错误",
                    'title_name': "Milvus集合不存在",
                    'sentence': f"无法加载集合 {collection_name}: {str(e)}",
                    'similarity': 0.0,
                    'text_type': "错误"
                }]
            })

        # 向量编码查询
        query_vector = model.encode([query_text], convert_to_numpy=True)[0]
        query_vector = normalize_vector(query_vector)

        # 向量搜索，增加搜索限制到更多的结果，确保有足够的候选
        search_params = {"metric_type": "COSINE", "params": {"ef": 100}}
        results = collection.search([query_vector], "embedding", search_params, limit=50)  # 增加到50个结果供筛选

        filtered_results = []

        # 收集所有结果并过滤掉重复的文本
        for result in results[0]:
            text_id = result.id
            distance = result.distance

            try:
                sentence_data = collection.query(
                    f"id == {text_id}", output_fields=["fulltext_id", "sentence"]
                )[0]

                # 过滤掉与原始查询相同的文本
                if user_query_fulltext_id is not None and sentence_data["fulltext_id"] == user_query_fulltext_id:
                    continue

                doc_title, title_name, text_type, page_id, doc_id = get_fulltext_info(cursor, sentence_data["fulltext_id"])

                # 应用过滤条件
                if filters and any(filters.get(f) for f in ['category_type', 'specific_category', 'document_type', 'compilation_time']):
                    # 获取文档的元数据信息用于过滤
                    document_info = get_document_metadata(cursor, doc_id)

                    # 检查是否符合过滤条件
                    if not matches_filters(document_info, filters):
                        print(f"文档 {doc_id} 不符合过滤条件，已跳过")
                        continue

                filtered_results.append({
                    "collection_name": collection_name,
                    "fulltext_id": sentence_data["fulltext_id"],
                    "sentence": sentence_data["sentence"],
                    "similarity": round(distance, 4),
                    "document_title": doc_title,
                    "title_name": title_name,
                    "text_type": text_type,
                    "page_id": page_id,
                    "doc_id": doc_id
                })
            except Exception as e:
                print(f"处理搜索结果时出错: {str(e)}")

        # 确保最多返回10条结果，按相似度排序
        result_list = sorted(filtered_results, key=lambda x: x["similarity"], reverse=True)[:10]
        print(f"过滤后的结果数量: {len(result_list)}")

        # 对结果进行高亮处理
        for result in result_list:
            if result.get("sentence"):
                # 提取中文字符用于高亮
                highlight_chars = list(set(re.findall(r'[\u4e00-\u9fff]', query_text)))
                result["sentence"] = highlight_text(result["sentence"], highlight_chars)

    except Exception as e:
        result_list.append({
            "collection_name": "error",
            "fulltext_id": 0,
            "sentence": f"检索过程中出现错误: {str(e)}",
            "similarity": 0.0,
            "document_title": "处理错误",
            "title_name": "处理错误",
            "text_type": "错误",
            "page_id": None,
            "doc_id": None
        })

    # 关闭连接
    try:
        connections.disconnect("default")
    except:
        pass
    try:
        db_connection.close()
    except:
        pass

    # 只有在真的没有任何结果时（搜索过程中出错），才返回无结果提示
    if not result_list:
        result_list.append({
            "collection_name": "empty",
            "fulltext_id": 0,
            "sentence": "没有找到相似的文本。请尝试输入不同的文本或减少句子数量。",
            "similarity": 0.0,
            "document_title": "无结果",
            "title_name": "无结果",
            "text_type": "信息",
            "page_id": None,
            "doc_id": None
        })

    return JsonResponse({
        'total': len(result_list),
        'query': query_text,
        'results': result_list
    })

def get_document_metadata(cursor, doc_id):
    """获取文档的元数据信息"""
    try:
        sql = """
            SELECT category_type, doc_specific_category, doc_style, compilation_time
            FROM documents
            WHERE doc_id = %s
        """
        cursor.execute(sql, (doc_id,))
        result = cursor.fetchone()
        return result or {}
    except Exception as e:
        print(f"获取文档元数据失败: {str(e)}")
        return {}

def matches_filters(document_info, filters):
    """检查文档是否符合过滤条件"""
    if not filters:
        return True  # 没有过滤条件，所有文档都匹配

    # 检查每个过滤条件
    if filters.get('category_type') and filters['category_type'] and str(document_info.get('category_type')) != filters['category_type']:
        return False

    if filters.get('specific_category') and filters['specific_category'] and document_info.get('doc_specific_category') != filters['specific_category']:
        return False

    if filters.get('document_type') and filters['document_type'] and document_info.get('doc_style') != filters['document_type']:
        return False

    if filters.get('compilation_time') and filters['compilation_time'] and document_info.get('compilation_time') and filters['compilation_time'] not in document_info['compilation_time']:
        return False

    return True  # 所有条件都匹配

def get_fulltext_info(cursor, fulltext_id):
    """获取全文的基本信息"""
    try:
        sql = "SELECT doc_id, title_id, text_type, page_number, page_type FROM full_text_1 WHERE full_text_id = %s"
        cursor.execute(sql, (fulltext_id,))
        fulltext_info = cursor.fetchone()
        if not fulltext_info:
            return "未知文献", "未知标题", "未知类型", None, None

        doc_id, title_id, text_type, page_number, page_type = fulltext_info

        cursor.execute("SELECT doc_title FROM documents WHERE doc_id = %s", (doc_id,))
        doc_title = cursor.fetchone()
        doc_title = doc_title[0] if doc_title else "未知文献"

        cursor.execute("SELECT title_name FROM titles WHERE title_id = %s", (title_id,))
        title_name = cursor.fetchone()
        title_name = title_name[0] if title_name else "未知标题"

        # 获取page_id
        page_id = None
        if page_number and page_type:
            cursor.execute("""
                SELECT page_id
                FROM pages
                WHERE doc_id = %s AND page_number = %s AND page_type = %s
                LIMIT 1
            """, (doc_id, page_number, page_type))
            page_row = cursor.fetchone()
            page_id = page_row[0] if page_row else None

        return doc_title, title_name, text_type, page_id, doc_id
    except Exception as e:
        print(f"获取文本信息失败: {str(e)}")
        return "数据库查询错误", "数据库查询错误", "错误", None, None

def get_fulltext_id_from_mysql(cursor, query_text):
    """根据文本内容查找对应的全文ID"""
    try:
        sql = """
            SELECT full_text_id
            FROM full_text_1
            WHERE MATCH(full_text) AGAINST(%s IN BOOLEAN MODE)
            LIMIT 1
        """
        cursor.execute(sql, (query_text,))
        result = cursor.fetchone()
        return result[0] if result else None
    except Exception as e:
        print(f"获取全文ID失败: {str(e)}")
        return None

@csrf_exempt
@require_http_methods(['POST'])
def get_compare_texts(request):
    """批量获取对比阅读所需的全文内容"""
    try:
        data = json.loads(request.body)
        items = data.get('items', [])

        if not items:
            return JsonResponse({
                'success': False,
                'error': '没有提供要获取的文本项'
            })

        # 获取数据库连接
        conn = get_mysql_connection()
        cursor = conn.cursor()

        try:
            texts = []
            for item in items:
                doc_id = item.get('doc_id')
                page_id = item.get('page_id')
                title_id = item.get('title_id')
                page_number = item.get('page_number')
                page_type = item.get('page_type')
                full_text_id = item.get('fulltext_id')

                print(f"处理文本项: doc_id={doc_id}, title_id={title_id}, page_number={page_number}, page_type={page_type}, page_id={page_id}")

                # 策略1: 通过title_id、page_number和page_type精确定位
                if title_id and page_number and page_type:
                    print("使用策略1: 通过title_id、page_number和page_type精确定位")
                    cursor.execute("""
                        SELECT p.page_id, p.full_text_id_list, p.doc_id,
                               d.doc_title, d.dynasty, d.doc_specific_category, d.doc_theme,
                               t.title_name, a.author_name
                        FROM pages p
                        JOIN documents d ON d.doc_id = p.doc_id
                        LEFT JOIN document_author_links dal ON dal.doc_id = d.doc_id
                        LEFT JOIN authors a ON a.author_id = dal.author_id
                        LEFT JOIN titles t ON t.title_id = %s
                        WHERE p.title_id = %s
                        AND p.page_number = %s
                        AND p.page_type = %s
                    """, (title_id, title_id, page_number, page_type))

                    page_result = cursor.fetchone()
                    if page_result:
                        page_id = page_result['page_id']
                        full_text_id_list = page_result['full_text_id_list']
                        doc_id = page_result['doc_id']
                        doc_title = page_result['doc_title']
                        dynasty = page_result['dynasty']
                        author_name = page_result['author_name']
                        doc_specific_category = page_result['doc_specific_category']
                        doc_theme = page_result['doc_theme']
                        title_name = page_result['title_name']
                        print(f"找到页面: page_id={page_id}, full_text_ids={full_text_id_list}")
                    else:
                        print("未找到匹配的页面")
                        continue


                # 策略2: 通过page_id直接获取
                elif full_text_id:
                    print("使用策略2: 通过full_text_id直接获取")
                    cursor.execute("""
                        SELECT p.page_id, p.full_text_id_list, p.page_number, p.page_type, p.doc_id,
                               d.doc_title, d.dynasty, d.doc_specific_category, d.doc_theme,
                               t.title_name, a.author_name
                        FROM pages p
                        JOIN full_text_1 ft ON ft.full_text_id = %s
                        JOIN documents d ON d.doc_id = ft.doc_id
                        JOIN document_author_links dal ON dal.doc_id = d.doc_id
                        JOIN authors a ON a.author_id = dal.author_id
                        LEFT JOIN titles t ON t.title_id = ft.title_id
                        WHERE p.doc_id = ft.doc_id
                        AND p.page_number = ft.page_number
                        AND p.page_type = ft.page_type
                    """, (full_text_id,))

                    page_result = cursor.fetchone()
                    if not page_result or not page_result['full_text_id_list']:
                        print(f"未找到page_id={page_id}的页面")
                        continue
                    full_text_id_list = page_result['full_text_id_list']
                    page_number = page_result['page_number']
                    page_type = page_result['page_type']
                    doc_id = page_result['doc_id']
                    doc_title = page_result['doc_title']
                    dynasty = page_result['dynasty']
                    author_name = page_result['author_name']
                    doc_specific_category = page_result['doc_specific_category']
                    doc_theme = page_result['doc_theme']
                    title_name = page_result['title_name']

                else:
                    print("缺少必要的定位信息")
                    continue

                # 获取所有相关的全文内容
                full_text_ids = full_text_id_list.split(',')
                placeholders = ','.join(['%s'] * len(full_text_ids))

                cursor.execute(f"""
                    SELECT ft.full_text_id, ft.full_text, ft.text_type, ft.full_text_order,
                           ft.related_id, t.title_name
                    FROM full_text_1 ft
                    LEFT JOIN titles t ON ft.title_id = t.title_id
                    WHERE ft.full_text_id IN ({placeholders})
                    ORDER BY ft.full_text_order
                """, tuple(full_text_ids))

                full_texts = cursor.fetchall()
                print(f"获取到{len(full_texts)}条文本记录")

                # 组织返回数据
                texts.append({
                    'page_id': page_id,
                    'doc_id': doc_id,
                    'title_id': title_id,
                    'page_number': page_number,
                    'page_type': page_type,
                    'doc_title': doc_title,
                    'dynasty': dynasty,
                    'author_name': author_name,
                    'doc_specific_category': doc_specific_category,
                    'doc_theme': doc_theme,
                    'title_name': title_name,
                    'full_texts': [{
                        'text': text['full_text'],
                        'text_type': text['text_type'],
                        'text_id': text['full_text_id'],
                        'related_id': text['related_id'],
                        'title_name': text['title_name']
                    } for text in full_texts]
                })

            print(f"总共处理了{len(texts)}个页面的文本")
            return JsonResponse({
                'success': True,
                'texts': texts
            })

        finally:
            cursor.close()
            conn.close()

    except json.JSONDecodeError:
        return JsonResponse({
            'success': False,
            'error': '无效的JSON数据'
        }, status=400)
    except Exception as e:
        print(f"处理过程中发生错误: {str(e)}")
        return JsonResponse({
            'success': False,
            'error': str(e)
        }, status=500)

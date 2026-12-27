from collections import defaultdict
from itertools import islice

from django.http import JsonResponse
from django.views import View
from .models import Doc, Title, FullText1, Page, Author, DALink
from django.db.models import Count, Q
import json
from django.shortcuts import get_object_or_404
import re
from django.conf import settings


class DocListView(View):
    def get(self, request):
        # 获取查询参数
        dynasty = request.GET.get('dynasty')
        category_type = request.GET.get('category_type')
        doc_specific_category = request.GET.get('doc_specific_category')
        doc_style = request.GET.get('doc_style')
        
        # 构建查询条件
        filters = {}
        if dynasty:
            filters['dynasty'] = dynasty
        # category_type兼容字符串和布尔
        if category_type is not None:
            if category_type is True or category_type is False:
                filters['category_type'] = category_type
            elif str(category_type).lower() == 'true':
                filters['category_type'] = True
            elif str(category_type).lower() == 'false':
                filters['category_type'] = False
        if doc_specific_category:
            filters['doc_specific_category'] = doc_specific_category
        if doc_style:
            filters['doc_style'] = doc_style
        
        # 获取书籍数据
        books = Doc.objects.filter(**filters)
        
        # 分离doc_type为True和False的书籍
        main_books = books.filter(doc_type=True).values('doc_id', 'doc_title', 'dynasty')
        supplement_books = books.filter(doc_type=False).values('doc_id', 'doc_title', 'dynasty')
        
        return JsonResponse({
            'main_books': list(main_books),
            'supplement_books': list(supplement_books)
        })

class DynastyStatsView(View):
    def get(self, request):
        # 统计各朝代的书籍数量，排除dynasty为null或空字符串的记录
        stats = Doc.objects.exclude(dynasty__isnull=True).exclude(dynasty='').values('dynasty').annotate(count=Count('doc_id')).order_by('dynasty')
        return JsonResponse(list(stats), safe=False)

class CategoryTreeView(View):
    def get(self, request):
        # 分类树结构（name显示繁体，value保持简体）
        category_tree = [
            {
                'name': '廣義類書',  # 繁体
                'value': 'true',    # 保持原样
                'children': [
                    {'name': '傳記', 'value': '传记'},      # name繁体，value简体
                    {'name': '譜牒', 'value': '谱牒'},
                    {'name': '姓名書', 'value': '姓名书'},
                    {'name': '韻書', 'value': '韵书'},
                ]
            },
            {
                'name': '狹義類書',  # 繁体
                'value': 'false',   # 保持原样
                'children': [
                    {
                        'name': '綜合性類書', 
                        'value': '综合性类书',  # 简体
                        'children': [
                            {'name': '綜合性類事類書', 'value': '类事'},
                            {'name': '綜合性類文類書', 'value': '类文'},
                            {'name': '綜合性事文一體類書', 'value': '事文一体'},
                        ]
                    },
                    {
                        'name': '專書性類書',
                        'value': '专书性类书',  # 简体
                        'children': [
                            {'name': '專書性類事類書', 'value': '类事'},
                            {'name': '專書性類文類書', 'value': '类文'},
                            {'name': '專書性類事類文類書', 'value': '事文一体'},
                        ]
                    },
                    {
                        'name': '主題內容',
                        'value': '主题内容',  # 简体
                        'children': [
                            {'name': '天', 'value': '天'},  # 简繁相同
                            {'name': '地', 'value': '地'},
                            {'name': '人', 'value': '人'},
                            {'name': '事', 'value': '事'},
                            {'name': '物', 'value': '物'},
                        ]
                    }
                ]
            }
        ]
        return JsonResponse(category_tree, safe=False)


class DocDetailView(View):
    def get(self, request, doc_id):
        try:
            doc = Doc.objects.get(doc_id=doc_id)
            # 获取关联的编纂者信息
            da_links = DALink.objects.filter(doc_id=doc_id).select_related('author_id')
            authors = [{
                'author_id': link.author_id.author_id,
                'author_name': link.author_id.author_name,
                'author_org': link.author_id.author_org,
                'role': link.role
            } for link in da_links]
            
            data = {
                'doc_id': doc.doc_id,
                'doc_title': doc.doc_title,
                'dynasty': doc.dynasty,
                'category_type': doc.category_type,
                'doc_specific_category': doc.doc_specific_category,
                'doc_style': doc.doc_style,
                'compilation_time': doc.compilation_time,
                'printing_time': doc.printing_time,
                'publication_time': doc.publication_time,
                'doc_type': doc.doc_type,
                'authors': authors,
                'doc_image':doc.doc_image,
                'source':doc.source,
            }
            return JsonResponse(data)
        except Doc.DoesNotExist:
            return JsonResponse({'error': 'Document not found'}, status=404)

class AuthorDetailView(View):
    def get(self, request, author_id):
        try:
            author = Author.objects.get(author_id=author_id)
            # 获取编纂者参与的文献
            da_links = DALink.objects.filter(author_id=author_id).select_related('doc_id')
            documents = [{
                'doc_id': link.doc_id.doc_id,
                'doc_title': link.doc_id.doc_title,
                'role': link.role
            } for link in da_links]
            
            data = {
                'author_id': author.author_id,
                'author_name': author.author_name,
                'author_org': author.author_org,
                'create_time': author.create_time.strftime('%Y-%m-%d %H:%M:%S'),
                'documents': documents  # 编纂者参与的文献列表
            }
            return JsonResponse(data)
        except Author.DoesNotExist:
            return JsonResponse({'error': 'Author not found'}, status=404)
        
class TitleTreeView(View):
    def get(self, request, doc_id):
        doc = get_object_or_404(Doc, doc_id=doc_id)
        children = defaultdict(list)
        titles = Title.objects.filter(doc_id=doc_id).order_by("title_order", "title_id")
        for title in titles:
            children[title.parent_id_id].append({
                "title_id": title.title_id,
                "title_name": title.title_name,
                "title_level": title.title_level,
                "children": children[title.title_id],
            })
        return JsonResponse({"doc_title": doc.doc_title, "tree": children[None]})


PAGE_ORDER = ("page_number", "page_type", "page_id")
PAGE_FIELDS = ("page_id", "page_number", "page_type", "title_id")
MAX_BATCH_PAGES = 20
TEXT_BATCH_SIZE = 1000
PAGE_CHUNK_SIZE = 100


def serialize_page_index(page):
    return {
        "page_id": page.page_id,
        "page_number": page.page_number,
        "page_type": page.page_type,
        "title_id": page.title_id_id,
    }


def page_texts(pages):
    ids_by_page = {
        page.page_id: {
            int(value) for token in (page.full_text_id_list or "").split(",")
            if (value := token.strip()).isascii() and value.isdecimal()
        }
        for page in pages
    }
    text_ids = sorted(set().union(*ids_by_page.values()))
    texts = {}
    for offset in range(0, len(text_ids), TEXT_BATCH_SIZE):
        rows = FullText1.objects.filter(
            full_text_id__in=text_ids[offset:offset + TEXT_BATCH_SIZE],
        ).values_list("full_text_id", "full_text_order", "full_text", "text_type", "related_id")
        texts.update((row[0], row) for row in rows)

    return {
        page_id: sorted((texts[text_id] for text_id in ids if text_id in texts),
                        key=lambda row: (row[1] is not None, row[1], row[0]))
        for page_id, ids in ids_by_page.items()
    }


def page_chunks(queryset):
    pages = queryset.iterator(chunk_size=PAGE_CHUNK_SIZE)
    while chunk := list(islice(pages, PAGE_CHUNK_SIZE)):
        yield chunk


def serialize_page_contents(request, pages):
    texts_by_page = page_texts(pages)
    for page in pages:
        image_list = page.page_image or []
        if not isinstance(image_list, list):
            image_list = [str(image_list)]
        yield {
            **serialize_page_index(page),
            "full_texts": [
                {"text_id": text_id, "text": text, "text_type": text_type, "related_id": related_id}
                for text_id, _, text, text_type, related_id in texts_by_page[page.page_id]
            ],
            "page_images": [
                request.build_absolute_uri(settings.MEDIA_URL + path) for path in image_list
            ],
        }


class PageIndexView(View):
    def get(self, request, doc_id):
        pages = Page.objects.filter(doc_id=doc_id).only(*PAGE_FIELDS).order_by(*PAGE_ORDER)
        return JsonResponse([serialize_page_index(page) for page in pages], safe=False)


class PageContentView(View):
    """保留原有整书响应和排序，逐批读取正文。"""

    def get(self, request, doc_id):
        pages = Page.objects.filter(doc_id=doc_id).order_by("page_number", "page_type")
        return JsonResponse([
            item for chunk in page_chunks(pages) for item in serialize_page_contents(request, chunk)
        ], safe=False)


class PageBatchView(View):
    def get(self, request, doc_id):
        raw_ids = request.GET.get("page_ids", "").split(",")
        if len(raw_ids) > MAX_BATCH_PAGES or any(
            not re.fullmatch(r"[1-9][0-9]{0,9}", value) for value in raw_ids
        ):
            return JsonResponse({"error": "page_ids 必须包含 1 至 20 个有效页 ID"}, status=400)
        pages = list(Page.objects.filter(doc_id=doc_id, page_id__in=raw_ids).order_by(*PAGE_ORDER))
        return JsonResponse(list(serialize_page_contents(request, pages)), safe=False)


class PageLocatorView(View):
    def get(self, request, doc_id):
        text_id = request.GET.get("full_text_id", "")
        if not re.fullmatch(r"[1-9][0-9]{0,9}", text_id):
            return JsonResponse({"error": "无效的段落 ID"}, status=400)
        # 页码来自页表。匹配完整的 ID，避免将 12 定位到包含 112 的页面。
        page_id = Page.objects.filter(
            doc_id=doc_id, full_text_id_list__regex=rf"(^|,)\s*{text_id}\s*(,|$)"
        ).order_by(*PAGE_ORDER).values_list("page_id", flat=True).first()
        return JsonResponse({"page_id": page_id})


class ChapterSearchView(View):
    def get(self, request, doc_id):
        query = request.GET.get("query", "").strip()
        title_id = request.GET.get("title_id", "")
        if not query or len(query) > 200 or not re.fullmatch(r"(null|[1-9][0-9]{0,9})", title_id):
            return JsonResponse({"error": "无效的关键词或章节"}, status=400)
        pages = Page.objects.filter(
            doc_id=doc_id, title_id=None if title_id == "null" else title_id,
        ).only("page_id", "full_text_id_list").order_by(*PAGE_ORDER)
        include_annotations = request.GET.get("annotations") != "false"
        results = []
        for chunk in page_chunks(pages):
            for page_id, texts in page_texts(chunk).items():
                for index, (text_id, _, text, text_type, _) in enumerate(texts):
                    if text and query in text and (include_annotations or text_type != "註疏"):
                        results.append({
                            "pageId": page_id, "textId": text_id, "textIndex": index,
                            "text": text[:103],
                        })
        return JsonResponse(results, safe=False)


class TitleTextsView(View):
    def get(self, request, doc_id, title_id):
        texts = FullText1.objects.filter(doc_id=doc_id, title_id=title_id).order_by("full_text_order")
        data = [{"full_text": text.full_text, "text_type": text.text_type} for text in texts]
        return JsonResponse(data, safe=False)
    

def supplement_book_info(request, doc_id):
    try:
        # Get the supplement book
        book = Doc.objects.get(doc_id=doc_id, doc_type=False)
        
        # Extract Chinese title by removing 《 and 》
        chinese_title =  book.doc_title
        
        # Find matching full text records
        matching_records = FullText1.objects.filter(
            Q(full_text=chinese_title) | 
            Q(full_text__startswith=chinese_title) |
            Q(full_text__contains=chinese_title)
        )
        
        # Get all content records where related_id matches the matching_records' full_text_id
        content_records = []
        for record in matching_records:
            contents = FullText1.objects.filter(
                related_id=record.full_text_id
            ).order_by('full_text_order')
            content_records.extend(contents)
        
        # Prepare response data
        response_data = {
            'book': {
                'doc_id': book.doc_id,
                'doc_title': book.doc_title,
                'dynasty': book.dynasty,
                'doc_specific_category': book.doc_specific_category,
                'doc_style': book.doc_style,
                'compilation_time': book.compilation_time,
                'printing_time': book.printing_time,
                'publication_time': book.publication_time,
                'source': book.source,
            },
            'contents': [
                {
                    'full_text_id': r.full_text_id,
                    'full_text': r.full_text,
                    'full_text_order': r.full_text_order,
                    'text_type': r.text_type,
                    'page_number': r.page_number,
                    'page_type': r.page_type,
                } for r in content_records
            ]
        }
        
        return JsonResponse(response_data)
    
    except Doc.DoesNotExist:
        return JsonResponse({'error': 'Supplement book not found'}, status=404)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=500)
    
def get_reconstructed_texts(request, doc_id):
    try:
        # (1) 获取当前文献标题并处理
        current_doc = Doc.objects.get(doc_id=doc_id)
        original_title = current_doc.doc_title
        
        # 查找full_text与书名相同的记录
        matching_texts = FullText1.objects.filter(
            full_text=original_title
        ).select_related('doc_id')
        
        results = []
        for text in matching_texts:
            # (2) 获取related_id对应的内容并按顺序组织
            related_contents = FullText1.objects.filter(
                related_id=text.full_text_id
            ).order_by('full_text_order')
            
            content_list = [{
                'text': item.full_text,
                'order': item.full_text_order,
                'text_type': item.text_type,
                'page_number': item.page_number,
                'page_type': item.page_type,
            } for item in related_contents]
            
            # (3) 获取标题层级链
            title_chain = []
            current_title_id = text.title_id_id  # 获取当前title_id
            
            # 循环获取父级标题直到没有父级
            while current_title_id:
                try:
                    title_obj = Title.objects.get(title_id=current_title_id)
                    title_chain.insert(0, {  # 插入到列表开头，保持从根到子的顺序
                        'title_id': title_obj.title_id,
                        'title_name': title_obj.title_name,
                        'title_level': title_obj.title_level
                    })
                    # 获取父级标题ID，如果存在则继续循环
                    current_title_id = title_obj.parent_id_id if title_obj.parent_id else None
                except Title.DoesNotExist:
                    break
            
            # (4) 在标题链最后添加文献标题
            title_chain.append({
                'title_id': None,
                'title_name': text.doc_id.doc_title,
                'title_level': 'document'
            })
            
            # (5) 组织返回数据，包含标题链
            results.append({
                'source_doc_id': text.doc_id.doc_id,
                'source_doc_title': text.doc_id.doc_title,
                'full_text_id': text.full_text_id,
                'title_chain': title_chain,  # 添加标题层级链（包含文献标题）
                'contents': content_list
            })
        
        return JsonResponse({
            'status': 'success',
            'original_title': original_title,
            'reconstructions': results,
        })
    
    except Doc.DoesNotExist:
        return JsonResponse({'status': 'error', 'message': '文献不存在'}, status=404)
    except Exception as e:
        return JsonResponse({'status': 'error', 'message': str(e)}, status=500)

# 引书信息
def get_book_origins(request, doc_id):
    """
    获取引书的来源类书信息
    :param doc_id: 当前引书ID
    """
    try:
        book = Doc.objects.get(doc_id=doc_id, doc_type=False)  # 确保是引书
        
        origin_books = []
        if book.doc_origin_id:
            try:
                # 处理doc_origin_id字符串，可能是"1,2,3"或"1"等形式
                origin_ids = [int(id_str.strip()) for id_str in book.doc_origin_id.split(',') if id_str.strip()]
                
                # 获取所有来源类书信息
                origin_books = Doc.objects.filter(
                    doc_id__in=origin_ids,
                    doc_type=True  # 只查询类书
                ).values('doc_id', 'doc_title').order_by('doc_title')
                
                origin_books = list(origin_books)
            except (ValueError, AttributeError) as e:
                print(f"解析doc_origin_id出错: {e}")
        
        return JsonResponse({
            'status': 'success',
            'data': {
                'origin_books': origin_books,
                'current_doc_id': doc_id
            }
        })
    
    except Doc.DoesNotExist:
        return JsonResponse({'status': 'error', 'message': '引书不存在'}, status=404)

def get_related_books(request):
    """
    获取同源引书
    :param current_doc_id: 当前引书ID (用于排除自身)
    :param origin_id: 来源类书ID
    """
    current_doc_id = request.GET.get('current_doc_id')
    origin_id = request.GET.get('origin_id')
    
    if not current_doc_id or not origin_id:
        return JsonResponse({'status': 'error', 'message': '参数缺失'}, status=400)
    
    try:
        # 查找所有doc_origin_id包含该origin_id的引书(排除自身)
        related_books = Doc.objects.filter(
            Q(doc_origin_id__contains=f",{origin_id},") |
            Q(doc_origin_id__startswith=f"{origin_id},") |
            Q(doc_origin_id__endswith=f",{origin_id}") |
            Q(doc_origin_id=f"{origin_id}"),
            doc_type=False  # 只查询引书
        ).exclude(doc_id=current_doc_id).values('doc_id', 'doc_title').order_by('doc_title')
        
        return JsonResponse({
            'status': 'success',
            'data': list(related_books)
        })
    
    except Exception as e:
        return JsonResponse({'status': 'error', 'message': str(e)}, status=500)
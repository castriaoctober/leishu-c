<div align="Left">

# Leishu

**面向古籍类书的结构化文献整理、检索与阅读平台**

从文本命中到原书出处，让古籍检索不止于“找到”，更能“核验”。

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Django](https://img.shields.io/badge/Django-5.x-092E20?logo=django&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-Relational-4479A1?logo=mysql&logoColor=white)
![Elasticsearch](https://img.shields.io/badge/Elasticsearch-Full--text-005571?logo=elasticsearch&logoColor=white)
![Ant Design](https://img.shields.io/badge/Ant%20Design-5.x-1677FF?logo=antdesign&logoColor=white)

[项目简介](#项目简介) · [功能展示](#功能展示) · [技术架构](#技术架构) · [快速开始](#快速开始) 

</div>

<img src="docs/images/homepage.png" alt="项目首页" width="840">

## 项目简介

类书是按门类或主题汇编既有典籍内容的文献类型，包含丰富的书目、编纂者、目录、原文、引书及出处信息。本项目将这些信息组织为可查询的结构化数据库，面向古籍整理和研究场景提供资源浏览、普通与高级检索、全文与异文候选检索、图文阅读、引书来源、对比阅读。

区别于简单的文本搜索，本项目以文献、目录、段落和页级标识连接数据，尝试让每个检索命中回到真实书页，以原文和书影核对出处。针对《太平御覽》等数千页长书，通过轻量页索引、按需加载、邻页预取和批量数据访问缩减无效开销。

## 功能展示

### 1. 古籍资源浏览

- 以分类、朝代等条件浏览文献，查看书目与编纂者信息。
- 从文献详情进入原书阅读，查询关联书籍与引书。

<img src="docs/images/resources.png" alt="资源浏览" width="720">

<img src="docs/images/book-detail.png" alt="书目详情" width="720">

### 2. 普通与高级检索

- 支持字段、条件组合、筛选及精确/模糊匹配等查询。
- 提供检索候选、高亮及进入对应文本的定位信息。
- 高级检索使用 MySQL 主数据进行结构化查找。

### 3. 全文与异文候选检索

- Elasticsearch 建立段落级倒排索引，进行词组、全文及模糊候选召回。
- 检索结果保留文献和段落标识，支持跳转原书和核对文本。
- 候选仅供研究比对，不替代真实古籍校勘结论。

<img src="docs/images/variant-search.png" alt="全文与异文检索" width="720">

### 4. 原书阅读与图文对照

- 多级目录，章页导航、A/B 叶、页码跳转与章内检索。
- 按页显示正文、书影、繁简转换和阅读偏好。
- 搜索/书签显式目标优先，未指定时恢复已保存阅读页。

<img src="docs/images/book-reader.png" alt="图文对照阅读器" width="720">


### 5. 引书来源与对比阅读

- 查阅引书信息及来源，展示对应原文内容
- 将多个候选文本放入对比阅读场景辅助核验。

<img src="docs/images/compare-reading.png" alt="对比阅读（待补充截图）" width="720">


## 技术架构
| 技术                               | 用途                                        |
| ---------------------------------- | ------------------------------------------- |
| React 19、React Router、Ant Design | SPA、检索界面、文献浏览、图文阅读及用户交互 |
| Axios                              | API 通信                                    |
| Django                             | 模块化后端、数据模型、查询接口与数据处理    |
| MySQL                              | 权威文献、目录、正文、页及用户状态          |
| Elasticsearch                      | 段落级全文/词组/模糊检索与高亮              |
| Jest、React Testing Library        | 阅读定位、缓存、竞态和失败重试相关回归测试  |

## 项目结构

```text
leishu/
├── React/
│   ├── public/                     # 静态资源、书籍图片
│   └── src/
│       ├── App.js                  # 页面路由与首页
│       └── component/
│           ├── books/              # 书目、阅读器、引书、编纂者
│           │   ├── BookReader.js
│           │   ├── BookReaderPages.js
│           │   └── BookReaderPages.test.js
│           ├── essearch/           # 全文/异文检索、对比
│           ├── search/             # 普通/高级检索历史入口
│           ├── resource/           # 数据整理
│           └── user/               # 用户相关
├── leishu_server/
│   ├── manage.py
│   ├── requirements.txt
│   ├── leishu_server/              # 配置、URLConf、WSGI/ASGI
│   ├── apps/
│   │   ├── read/                   # 文献模型、目录、页与定位
│   │   ├── search/                 # MySQL 检索与对读
│   │   ├── essearch/               # ES 索引与搜索
│   │   ├── resource/               # 文献录入和关系维护
│   │   ├── user/                   # 用户、收藏、书签、历史
│   │   └── index/                  # 首页相关入口
│   ├── media/                      # 书影媒体
│   └── utils/                      # 数据辅助工具
└── docs/
    └── images/                     # README 截图
```

## 快速开始

1. 环境准备

- Python 3.11，Node.js/npm
- MySQL 服务
- Elasticsearch 服务
- Django 5.0.4
- MySQL 9.0.1
- ES 7.17.26

依赖版本参见 `React/package.json` 和 `leishu_server/requirements.txt`

2. 下载源码
3. 前后端依赖安装与启动
    ```bash
    # 后端
    cd leishu_server
    python -m pip install -r requirements.txt
    python manage.py runserver 127.0.0.1:8000
    ```

    在 `.env.development` 或`.env.production`文件中配置URL，例如

    ```dotenv
    REACT_APP_API_BASE_URL=http://127.0.0.1:8000
    ```

    ```bash
    # 前端
    cd React
    npm install 
    npm start
    ```
4. 数据库与初始化检索索引

    - 请确认 MySQL 已有数据且可用
    - 请确认ELasticSearch可访问且已安装ik中文分词器

## 项目声明

本项目用于古籍文献数据管理与研究辅助。古籍整理版本、书影、标注及数据库可能各自具有不同使用权限，数据与媒体文件需依据其授权使用，不因源代码公开即获得相同授权。





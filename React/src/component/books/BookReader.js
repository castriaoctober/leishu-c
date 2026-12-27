import React, { useState, useEffect, useRef, useMemo } from "react";
import axios from "axios";
import { useParams, useNavigate, Link, useLocation } from "react-router-dom";
import introJs from "intro.js";
import "intro.js/introjs.css";
import "./BookReader.css";
import UserButton from "../../component/user/UserButton";
import { Switch } from "antd";
import { resolveInitialPage, usePageContents } from "./BookReaderPages";

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;

// 浮窗搜索組件
const SearchFloatWindow = ({
  isVisible,
  onClose,
  searchQuery,
  setSearchQuery,
  searchMode,
  setSearchMode,
  onSearch,
  searchResults,
  currentResultIndex,
  onNavigateResult,
  isSearching,
  searchError,
}) => {
  if (!isVisible) return null;

  return (
    <>
      <div className="search-float-overlay" onClick={onClose} />
      <div className="search-float-window">
        <div className="search-float-header">
          <h3>搜索</h3>
          <button className="search-float-close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="search-mode-selector">
          <div
            className={`search-mode-option ${
              searchMode === "book" ? "active" : ""
            }`}
            onClick={() => setSearchMode("book")}
          >
            搜本章
          </div>
          <div
            className={`search-mode-option ${
              searchMode === "page" ? "active" : ""
            }`}
            onClick={() => setSearchMode("page")}
          >
            搜本頁
          </div>
        </div>

        <div className="search-float-content">
          <div className="search-float-input-group">
            <input
              type="text"
              placeholder="輸入搜索關鍵詞..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="search-float-input"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  onSearch(searchQuery);
                }
              }}
            />
            <button
              onClick={() => onSearch(searchQuery)}
              className="search-float-search-btn"
              disabled={isSearching}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="12"
                height="12"
                viewBox="2 0 16 14"
                fill="none"
              >
                <path
                  d="M6.99967 1.3335C3.87006 1.3335 1.33301 3.87055 1.33301 7.00016C1.33301 10.1298 3.87006 12.6668 6.99967 12.6668C8.20329 12.6668 9.31927 12.2916 10.237 11.6517L12.9592 14.3739C13.3498 14.7644 13.9829 14.7644 14.3734 14.3739C14.764 13.9834 14.764 13.3502 14.3734 12.9597L11.6512 10.2375C12.2911 9.31975 12.6663 8.20378 12.6663 7.00016C12.6663 3.87055 10.1293 1.3335 6.99967 1.3335ZM3.33301 7.00016C3.33301 4.97512 4.97463 3.3335 6.99967 3.3335C9.02472 3.3335 10.6663 4.97512 10.6663 7.00016C10.6663 9.02521 9.02472 10.6668 6.99967 10.6668C4.97463 10.6668 3.33301 9.02521 3.33301 7.00016Z"
                  fill="white"
                />
              </svg>
              {isSearching ? "搜索中..." : "搜索"}
            </button>
          </div>

          {searchResults.length > 0 && (
            <div className="search-float-results">
              <div className="search-float-results-header">
                <span>找到 {searchResults.length} 個結果</span>
                <div className="search-float-navigation">
                  <button
                    onClick={() => onNavigateResult("prev")}
                    disabled={searchResults.length === 0}
                    className="search-float-nav-btn"
                  >
                    ↑
                  </button>
                  <span>
                    {currentResultIndex + 1}/{searchResults.length}
                  </span>
                  <button
                    onClick={() => onNavigateResult("next")}
                    disabled={searchResults.length === 0}
                    className="search-float-nav-btn"
                  >
                    ↓
                  </button>
                </div>
              </div>

              <div className="search-float-results-list">
                {searchResults.map((result, index) => (
                  <div
                    key={index}
                    className={`search-float-result-item ${
                      index === currentResultIndex ? "search-float-current" : ""
                    }`}
                    onClick={() => {
                      // 直接跳轉到對應結果
                      onNavigateResult(index);
                      // 關閉浮窗
                      onClose();
                    }}
                  >
                    <div className="search-float-result-meta">
                      第{result.pageIndex + 1}頁 - 第{result.textIndex + 1}段
                    </div>
                    <div className="search-float-result-text">
                      {result.text.length > 100
                        ? result.text.substring(0, 100) + "..."
                        : result.text}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {searchError && <p role="alert">{searchError}</p>}
          {currentResultIndex === -1 && !isSearching && !searchError && (
            <p className="search-float-no-results">找不到符合的段落</p>
          )}
        </div>
      </div>
    </>
  );
};

const ReadBook = () => {
  const { doc_id } = useParams();
  const { key, state } = useLocation();
  return <Reader key={`${doc_id}:${key}`} doc_id={doc_id} target={state} />;
};

const Reader = ({ doc_id, target }) => {
  const navigate = useNavigate();
  const [docTitle, setDocTitle] = useState("");
  const [titles, setTitles] = useState([]);
  const [pages, setPages] = useState([]);
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [indexStatus, setIndexStatus] = useState("loading");
  const [indexAttempt, setIndexAttempt] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const initialPageId = useRef(null);
  const focusedText = useRef(false);
  const [progressKey] = useState(() => {
    const userId = JSON.parse(localStorage.getItem("userInfo"))?.userId ?? "guest";
    return `book-reader-progress:${userId}:${doc_id}`;
  });
  const [showImage, setShowImage] = useState(false);
  const [showAnnotations, setShowAnnotations] = useState(true);
  const [selectionData, setSelectionData] = useState({
    text: "",
    position: { x: 0, y: 0 },
    show: false,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [currentResultIndex, setCurrentResultIndex] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [searchMode, setSearchMode] = useState("book");
  const textRefs = useRef([]);
  const searchRequest = useRef(null);
  const [searchError, setSearchError] = useState("");

  // 圖片和文本拖動
  const [imageContainerWidth, setImageContainerWidth] = useState(500);
  const dragHandleRef = useRef(null);
  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const startWidthRef = useRef(0);

  const [pageInputValue, setPageInputValue] = useState("");
  const [isEditingPage, setIsEditingPage] = useState(false);

  // 浮窗搜索相關狀態
  const [showSearchFloat, setShowSearchFloat] = useState(false);

  // 拖動處理函數
  const handleMouseDown = (e) => {
    isDraggingRef.current = true;
    startXRef.current = e.clientX;
    startWidthRef.current = imageContainerWidth;
    document.body.style.cursor = "col-resize";
    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  };

  const handleMouseMove = (e) => {
    if (!isDraggingRef.current) return;
    const deltaX = e.clientX - startXRef.current;
    const newWidth = Math.max(
      300,
      Math.min(1000, startWidthRef.current - deltaX)
    );
    setImageContainerWidth(newWidth);
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
    document.body.style.cursor = "";
    document.removeEventListener("mousemove", handleMouseMove);
    document.removeEventListener("mouseup", handleMouseUp);
  };

  // 在組件卸載時清除事件監聽器
  useEffect(() => {
    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, []);

  // 獲取遞歸樹標題的代碼，用於展示當前所在位置
  const findTitleInTree = (titles, titleId) => {
    for (const title of titles) {
      if (title.title_id === titleId) return title;
      if (title.children?.length) {
        const found = findTitleInTree(title.children, titleId);
        if (found) return found;
      }
    }
    return null;
  };

  // 用戶收藏功能代碼
  const CollectionButton = () => {
    // 獲取當前用戶數據、文檔數據，設置常量變量
    const { doc_id } = useParams();
    const userInfo = JSON.parse(localStorage.getItem("userInfo"));
    const [isCollected, setIsCollected] = useState(false);
    const [loading, setLoading] = useState(false);
    const [initialCheckLoading, setInitialCheckLoading] = useState(true);

    useEffect(() => {
      const checkCollectionStatus = async () => {
        if (!userInfo || !userInfo.userId) {
          setInitialCheckLoading(false);
          return;
        }

        try {
          const response = await fetch(
            `${API_BASE_URL}/user/collections/check/?user_id=${userInfo.userId}&doc_id=${doc_id}`
          );

          if (!response.ok) {
            throw new Error("檢查收藏狀態失敗");
          }

          const data = await response.json();
          setIsCollected(data.is_collected);
        } catch (error) {
          console.error("檢查收藏狀態失敗:", error);
        } finally {
          setInitialCheckLoading(false);
        }
      };

      checkCollectionStatus();
    }, [doc_id, userInfo]);

    // 檢查初始收藏狀態
    const handleCollection = async () => {
      if (!userInfo || !userInfo.userId) {
        alert("請先登錄");
        return;
      }

      setLoading(true);
      const action = isCollected ? "delete" : "add";

      try {
        const response = await fetch(`${API_BASE_URL}/user/collections/`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            user_id: userInfo.userId,
            doc_id: parseInt(doc_id),
            action: action,
          }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.message || "操作失敗");
        }

        setIsCollected(!isCollected);
      } catch (error) {
        console.error("操作失敗:", error);
        alert(error.message);
      } finally {
        setLoading(false);
      }
    };

    return (
      <button
        onClick={handleCollection}
        disabled={loading}
        className="read-collection-btn"
        title={isCollected ? "取消收藏" : "收藏"}
      >
        {isCollected ? "- 收藏" : "+ 收藏"}
      </button>
    );
  };

  // 當前頁面數據
  const currentPage = pages[currentPageIndex];
  const selectedTitleId = currentPage?.title_id ?? null;
  const { content, pageError, retryPage } = usePageContents(doc_id, pages, currentPageIndex);
  const fromSearchResult = Boolean(
    (target?.full_text_id || target?.title_id || target?.page_type) &&
    currentPage?.page_id === initialPageId.current
  );
  const pagePositions = useMemo(
    () => new Map(pages.map((page, index) => [page.page_id, index])),
    [pages]
  );

  // 通過標題id和頁碼數，頁碼類別分類
  const pagesByTitle = useMemo(() => {
    const grouped = {};
    pages.forEach((page) => {
      const titleId = page.title_id || "null";
      if (!grouped[titleId]) {
        grouped[titleId] = [];
      }
      grouped[titleId].push(page);
    });

    return grouped;
  }, [pages]);

  // 獲取標題名
  const titleIdsInOrder = useMemo(() => {
    const seen = new Set();
    const result = [];
    pages.forEach((page) => {
      if (page.title_id && !seen.has(page.title_id)) {
        seen.add(page.title_id);
        result.push(page.title_id);
      }
    });
    return result;
  }, [pages]);

  // Get current title index
  const currentTitleIndex = useMemo(() => {
    if (!selectedTitleId) return -1;
    return titleIdsInOrder.indexOf(selectedTitleId);
  }, [selectedTitleId, titleIdsInOrder]);

  // Get pages for current title
  const currentTitlePages = useMemo(() => {
    if (!selectedTitleId) return pagesByTitle["null"] || [];
    return pagesByTitle[selectedTitleId] || [];
  }, [selectedTitleId, pagesByTitle]);

  // Get current page index within current title
  const currentPageInTitleIndex = useMemo(() => {
    if (!currentPage || currentTitlePages.length === 0) return -1;
    return currentTitlePages.findIndex((page) => page.page_id === currentPage.page_id);
  }, [currentPage, currentTitlePages]);

  useEffect(() => {
    const controller = new AbortController();
    axios.get(`${API_BASE_URL}/read/docs/${doc_id}/titles/`, {
      signal: controller.signal,
    }).then(({ data }) => {
      setTitles(data.tree);
      setDocTitle(data.doc_title);
    }).catch((error) => {
      if (!controller.signal.aborted) console.error("Error fetching titles:", error);
    });
    return () => controller.abort();
  }, [doc_id]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const base = `${API_BASE_URL}/read/docs/${doc_id}/pages`;
    const locator = /^[1-9][0-9]{0,9}$/.test(String(target?.full_text_id))
      ? axios.get(`${base}/locate/`, { signal, params: { full_text_id: target.full_text_id } })
      : Promise.resolve(null);

    setIndexStatus("loading");
    Promise.all([axios.get(`${base}/index/`, { signal }), locator]).then(([{ data }, located]) => {
      if (signal.aborted) return;
      const index = resolveInitialPage(data, target, located?.data.page_id, localStorage.getItem(progressKey));
      initialPageId.current = data[index]?.page_id;
      setCurrentPageIndex(index);
      setPages(data);
      setIndexStatus("ready");
    }).catch(() => {
      if (!signal.aborted) setIndexStatus("error");
    });
    return () => controller.abort();
  }, [doc_id, target, progressKey, indexAttempt]);

  useEffect(() => {
    if (content) localStorage.setItem(progressKey, String(content.page_id));
  }, [content, progressKey]);

  useEffect(() => {
    if (!content || content.page_id !== initialPageId.current || !target?.full_text_id || focusedText.current) return;
    const index = content.full_texts.findIndex((text) => text.text_id === Number(target.full_text_id));
    const paragraph = textRefs.current[index];
    if (paragraph) {
      focusedText.current = true;
      paragraph.scrollIntoView({ behavior: "smooth", block: "center" });
      paragraph.classList.add("read-jump-highlight");
    }
  }, [content, target, showAnnotations]);

  useEffect(() => () => searchRequest.current?.abort(), []);

  // 在頁面完全加載後記錄歷史
  useEffect(() => {
    const recordViewHistory = async () => {
      // 確保頁面數據已經加載完成
      if (!pages.length || !docTitle) {
        return;
      }

      const userInfo = JSON.parse(localStorage.getItem("userInfo"));

      if (!userInfo || !userInfo.userId) {
        console.log("用戶未登錄，跳過歷史記錄");
        return;
      }

      const requestData = {
        user_id: userInfo.userId,
        doc_id: parseInt(doc_id),
      };

      console.log("準備發送的歷史記錄數據:", requestData);

      try {
        const response = await fetch(`${API_BASE_URL}/user/history/`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(requestData),
        });

        console.log("歷史記錄響應狀態:", response.status);

        if (!response.ok) {
          const errorData = await response.json();
          console.error("歷史記錄錯誤響應:", errorData);
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        console.log("歷史記錄成功響應:", data);
      } catch (error) {
        console.error("歷史記錄請求失敗:", error);
      }
    };

    recordViewHistory();
  }, [doc_id, pages.length, docTitle]); // 依賴項改為 pages.length 和 docTitle

  const selectTitle = (titleId) => {
    const firstPage = pagesByTitle[titleId]?.[0];
    if (firstPage) {
      searchRequest.current?.abort();
      setIsSearching(false);
      setCurrentPageIndex(pagePositions.get(firstPage.page_id));
      setSidebarOpen(false);
    }
  };

  const navigateToChapter = (direction) => {
    const nextIndex = currentTitleIndex + (direction === "next" ? 1 : -1);
    selectTitle(titleIdsInOrder[nextIndex]);
  };

  const navigateToPage = (direction) => {
    jumpToPage(currentPageInTitleIndex + (direction === "next" ? 1 : -1));
  };

  const handleTextSelection = () => {
    const selection = window.getSelection();
    const selectedText = selection.toString().trim();

    if (selectedText.length > 0) {
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();

      setSelectionData({
        text: selectedText,
        position: {
          x: rect.left + window.scrollX,
          y: rect.top + window.scrollY - 50,
        },
        show: true,
      });
    } else {
      setSelectionData((prev) => ({ ...prev, show: false }));
    }
  };

  // 書籤功能需要的變量
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [tagText, setTagText] = useState("");
  const [isAddingBookmark, setIsAddingBookmark] = useState(false); // 加載狀態

  // 書籤功能的函數代碼
  const handleAddBookmark = async () => {
    if (!noteText.trim()) {
      alert("請輸入書籤備註");
      return;
    }

    const userInfo = JSON.parse(localStorage.getItem("userInfo"));
    if (!userInfo || !userInfo.userId) {
      alert("請先登錄");
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/user/bookmarks/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          user_id: userInfo.userId,
          doc_id: parseInt(doc_id),
          page_id: currentPage?.page_id,
          action: "add",
          note: noteText,
          tag: tagText,
          selection_data: selectionData.text,
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "添加書籤失敗");
      }

      alert("書籤添加成功");
      setShowNoteInput(false);
      setNoteText("");
      setTagText("");
    } catch (error) {
      console.error("添加書籤出錯:", error);
      alert(error.message);
    }
  };

  // 複製功能相關函數代碼
  const handleCopyText = () => {
    if (!selectionData.text) return;

    // 獲取當前文檔標題
    const currentDocTitle = docTitle || "未知文檔";

    // 獲取完整的標題層級路徑
    const getTitlePath = (titleId) => {
      const findPath = (titles, targetId, path = []) => {
        for (const title of titles) {
          if (title.title_id === targetId) {
            return [...path, title.title_name];
          }
          if (title.children?.length) {
            const found = findPath(title.children, targetId, [
              ...path,
              title.title_name,
            ]);
            if (found) return found;
          }
        }
        return null;
      };

      return findPath(titles, titleId) || ["無標題"];
    };

    const titlePath = selectedTitleId
      ? getTitlePath(selectedTitleId)
      : ["無標題"];
    const fullTitlePath = titlePath.join(" > ");

    // 獲取頁碼信息
    const pageInfo = currentPage
      ? `頁碼: ${currentPage.page_number} (${
          currentPage.page_type === "A" ? "右頁" : "左頁"
        })`
      : "未知頁碼";

    // 組合文本
    const textToCopy = `${selectionData.text}\n\n—— 出自${currentDocTitle} ${fullTitlePath}\n${pageInfo}`;

    // 使用Clipboard API複製文本
    navigator.clipboard
      .writeText(textToCopy)
      .then(() => {
        alert("已複製文本幷包含完整出處信息");
      })
      .catch((err) => {
        console.error("複製失敗:", err);
        // 降級方案：使用document.execCommand
        const textarea = document.createElement("textarea");
        textarea.value = textToCopy;
        document.body.appendChild(textarea);
        textarea.select();
        try {
          document.execCommand("copy");
          alert("已複製文本幷包含完整出處信息");
        } catch (e) {
          console.error("降級複製方案也失敗:", e);
          alert("複製失敗，請手動複製");
        }
        document.body.removeChild(textarea);
      });
  };

  //這裡是相關的操作，包括添加書籤、檢索、 複製操作
  const handleAction = (action) => {
    const currentPageId = currentPage?.page_id;
    const userInfo = JSON.parse(localStorage.getItem("userInfo"));

    switch (action) {
      case "comment":
        const userInfo = JSON.parse(localStorage.getItem("userInfo"));
        if (!userInfo || !userInfo.userId) {
          alert("請先登錄");
          break;
        }
        setShowNoteInput(true);
        console.log("添加書籤:", selectionData.text);
        console.log("當前頁面:", currentPageId);
        console.log("當前文檔:", doc_id);
        console.log("當前用戶:", userInfo.userId);
        break;
      case "search":
        handleVariantSearch(selectionData.text);
        break;
      case "copy":
        console.log("執行復制操作:", selectionData.text);
        handleCopyText();
        break;
      case "search_in_book":
      case "search_in_page":
        setSearchQuery(selectionData.text);
        setSearchMode(action === "search_in_book" ? "book" : "page");
        handleSearch(
          selectionData.text,
          action === "search_in_book" ? "book" : "page"
        );
        break;
      default:
        break;
    }
    setSelectionData((prev) => ({ ...prev, show: false }));
  };

  // 處理檢索傳遞
  const handleVariantSearch = (queryText) => {
    if (!queryText.trim()) return;
    try {
      navigate("/EsSearch", {
        state: {
          searchQuery: queryText,
          searchType: "variant",
          useMilvus: true, // 標記使用 milvus 檢索
          fromBookReader: true, // 標記來源於閱讀器
          sourceInfo: {
            docId: doc_id,
            pageId: currentPage?.page_id,
            titleId: selectedTitleId,
            pageNumber: currentPage?.page_number,
            pageType: currentPage?.page_type,
          },
        },
      });
    } catch (error) {
      console.error("搜索出錯:", error);
    }
  };

  // 處理文檔內檢索
  const handleSearch = async (value, mode = searchMode) => {
    const query = value.trim();
    searchRequest.current?.abort();
    setSearchResults([]);
    setCurrentResultIndex(0);
    setSearchError("");
    setIsSearching(false);
    if (!query || !currentPage) return;
    if (query.length > 200) {
      setSearchError("關鍵詞最多 200 字");
      return;
    }

    const controller = new AbortController();
    searchRequest.current = controller;
    setIsSearching(true);
    try {
      let results;
      if (mode === "page") {
        if (!content) {
          setSearchError("請等待本頁正文加載");
          return;
        }
        results = content.full_texts.flatMap((text, textIndex) =>
          text.text?.includes(query) && (showAnnotations || text.text_type !== "註疏")
            ? [{ pageIndex: currentPageIndex, textIndex, text: text.text }]
            : []
        );
      } else {
        const { data } = await axios.get(`${API_BASE_URL}/read/docs/${doc_id}/pages/search/`, {
          signal: controller.signal,
          params: { query, title_id: selectedTitleId ?? "null", annotations: showAnnotations },
        });
        results = data.map((hit) => ({ ...hit, pageIndex: pagePositions.get(hit.pageId) }))
          .filter((hit) => hit.pageIndex != null);
      }
      if (controller.signal.aborted) return;
      setSearchResults(results);
      setCurrentResultIndex(results.length > 0 ? 0 : -1);
      if (mode === "book" && results.length > 0) setCurrentPageIndex(results[0].pageIndex);
    } catch (error) {
      if (!controller.signal.aborted) setSearchError("搜索失敗，請重試");
    } finally {
      if (!controller.signal.aborted) setIsSearching(false);
    }
  };

  // 浮窗搜索處理函數
  const handleFloatSearch = (query) => {
    handleSearch(query, searchMode);
  };

  // 浮窗搜索結果導航
  const handleFloatNavigateResult = (directionOrIndex) => {
    if (typeof directionOrIndex === "number") {
      // 直接跳轉到指定索引
      setCurrentResultIndex(directionOrIndex);
      if (searchMode === "book") {
        setCurrentPageIndex(searchResults[directionOrIndex].pageIndex);
      }
    } else {
      // 使用方向導航
      navigateToResult(directionOrIndex);
    }
  };

  // 本頁檢索結果導航
  const navigateToResult = (direction) => {
    if (searchResults.length === 0) return;

    let newIndex;
    if (direction === "next") {
      newIndex = (currentResultIndex + 1) % searchResults.length;
    } else {
      newIndex =
        (currentResultIndex - 1 + searchResults.length) % searchResults.length;
    }

    setCurrentResultIndex(newIndex);

    if (searchMode === "book") {
      setCurrentPageIndex(searchResults[newIndex].pageIndex);
    }
  };

  // 高光功能
  const highlightText = (text, textIndex) => {
    if (!searchQuery || searchQuery.trim() === "") return text;

    const query = searchQuery.trim();
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const parts = text.split(new RegExp(`(${escaped})`, "gi"));
    return parts.map((part, i) => {
      const isMatch = part.toLowerCase() === query.toLowerCase();
      const isCurrentResult =
        currentResultIndex >= 0 &&
        searchResults[currentResultIndex]?.textIndex === textIndex &&
        searchResults[currentResultIndex]?.pageIndex === currentPageIndex;

      return isMatch ? (
        <span
          key={i}
          style={{
            backgroundColor: isCurrentResult ? "#f7dda1" : "#f7dda1",
            fontWeight: isCurrentResult ? "normal" : "normal",
            color: isCurrentResult ? "inherit" : "inherit",
          }}
        >
          {part}
        </span>
      ) : (
        part
      );
    });
  };

  // 顯示文本
  const renderTextParagraph = (text, index) => {
    const isSubtitle = text.related_id === null && text.text_type !== "註疏";
    if (text.text_type === "註疏" && !showAnnotations) {
      return null;
    }

    const paragraphStyle = {
      marginBottom: "1em",
      color: text.text_type === "註疏" ? "#666" : "inherit",
      textAlign: "left",
      fontWeight: isSubtitle ? "600" : "400",
      fontSize: isSubtitle ? "22px" : `18px`,
      marginTop: isSubtitle ? "1.5em" : "0",
    };

    return (
      <p
        key={text.text_id}
        ref={(element) => { textRefs.current[index] = element; }}
        style={paragraphStyle}
        onMouseUp={handleTextSelection}
        data-text-id={text.text_id} // 添加 data-text-id 屬性用於精確定位
      >
        {text.text_type === "註疏" && <strong>[注] </strong>}
        {highlightText(text.text ?? "", index)}
      </p>
    );
  };

  // 計算當前章節的總頁數（合併A/B頁）
  const getTotalPagesInChapter = useMemo(() => {
    if (!currentTitlePages.length) return 0;
    const uniquePages = new Set();
    currentTitlePages.forEach((page) => {
      uniquePages.add(page.page_number);
    });
    return uniquePages.size;
  }, [currentTitlePages]);

  // 處理頁碼輸入
  const handlePageInputChange = (e) => {
    setPageInputValue(e.target.value);
  };

  // 處理頁碼跳轉
  const handlePageJump = (e) => {
    if (e.key === "Enter") {
      const inputValue = pageInputValue.trim();
      const pageMatch = inputValue.match(/^(\d+)([AaBb])?$/);

      if (pageMatch) {
        const targetPageNumber = parseInt(pageMatch[1]);
        const targetPageType = pageMatch[2]?.toUpperCase() || "A";

        // 在當前標題的頁面中查找目標頁面
        const targetPageIndex = currentTitlePages.findIndex(
          (page) =>
            page.page_number === targetPageNumber &&
            page.page_type === targetPageType
        );

        if (targetPageIndex !== -1) {
          jumpToPage(targetPageIndex);
        } else {
          alert("未找到指定頁碼");
        }
      } else {
        alert("請輸入正確的頁碼格式，例如：1A 或 1B");
      }

      setIsEditingPage(false);
      setPageInputValue("");
    } else if (e.key === "Escape") {
      setIsEditingPage(false);
      setPageInputValue("");
    }
  };

  // 開始編輯頁碼
  const startPageEdit = () => {
    if (currentPage) {
      setPageInputValue(`${currentPage.page_number}${currentPage.page_type}`);
      setIsEditingPage(true);
    }
  };

  // 生成智能分頁按鈕
  const generatePageButtons = () => {
    if (!currentTitlePages || currentTitlePages.length === 0) return [];

    const totalPages = currentTitlePages.length;
    const currentIndex = currentPageInTitleIndex;
    const buttons = [];

    // 如果總頁數少於等於7，顯示所有頁面
    if (totalPages <= 7) {
      for (let i = 0; i < totalPages; i++) {
        buttons.push(i);
      }
      return buttons;
    }

    // 智能分頁邏輯
    const showPages = 5; // 最多顯示5個按鈕
    let start = Math.max(0, currentIndex - Math.floor(showPages / 2));
    let end = Math.min(totalPages - 1, start + showPages - 1);

    // 調整起始位置，確保顯示足夠的按鈕
    if (end - start < showPages - 1) {
      start = Math.max(0, end - showPages + 1);
    }

    // 添加第一頁
    if (start > 0) {
      buttons.push(0);
      if (start > 1) {
        buttons.push("..."); // 省略號
      }
    }

    // 添加中間頁面
    for (let i = start; i <= end; i++) {
      buttons.push(i);
    }

    // 添加最後一頁
    if (end < totalPages - 1) {
      if (end < totalPages - 2) {
        buttons.push("..."); // 省略號
      }
      buttons.push(totalPages - 1);
    }

    return buttons;
  };

  // 跳轉到指定頁面
  const jumpToPage = (pageIndex) => {
    if (
      pageIndex === "..." ||
      pageIndex < 0 ||
      pageIndex >= currentTitlePages.length
    ) {
      return;
    }

    setCurrentPageIndex(pagePositions.get(currentTitlePages[pageIndex].page_id));
  };

  // 用戶引導，使用pages.length確保其在頁面加載完成後加載，使用localstorage檢測用戶是否為第一次登錄網頁
  useEffect(() => {
    const hasSeenGuide = localStorage.getItem("hasSeenBookReaderGuide");

    if (!hasSeenGuide && pages.length > 0) {
      // 確保頁面內容已加載
      const startGuide = () => {
        introJs()
          .setOptions({
            steps: [
              {
                element: document.querySelector(".read-action-btns"),
                intro: `
              <h3>操作工具欄</h3>
              <p>這裡提供了文檔閱讀的輔助功能：</p>
              <ul>
                <li><strong>顯示註疏</strong>：切換顯示/隱藏註釋內容</li>
                <li><strong>顯示書影</strong>：閱讀本頁面文本對應的書籍原文圖片</li>
                <li><strong>搜索</strong>：可對單頁內容、全書內容進行檢索</li>
              </ul>
            `,
                position: "bottom",
              },
              {
                element: document.querySelector(".read-content-main"),
                intro: `
              <h3>正文內容區</h3>
              <p>這是文檔的主要閱讀區域：</p>
              <ul>
                <li><strong>選擇文本</strong>：選中文本會彈出操作菜單，可添加書籤、檢索異文或複製文本</li>
                <li><strong>添加書籤</strong>：需登錄後操作，可在用戶中心查看書籤</li>
                <li><strong>檢索異文</strong>：對選中的文本進行異文檢索</li>
                <li><strong>複製文本</strong>：複製選中文本並自動添加出處</li>
              </ul>
            `,
                position: "top",
              },
            ],
            showProgress: true,
            showBullets: false,
            doneLabel: "完成",
            nextLabel: "下一步",
            prevLabel: "上一步",
            skipLabel: "跳過",
            exitOnOverlayClick: false,
          })
          .oncomplete(() => {
            localStorage.setItem("hasSeenBookReaderGuide", "true");
          })
          .onexit(() => {
            localStorage.setItem("hasSeenBookReaderGuide", "true");
          })
          .start();
      };

      // 使用setTimeout確保DOM完全渲染
      const timer = setTimeout(() => {
        if (
          document.querySelector(".read-action-btns") &&
          document.querySelector(".read-content-main")
        ) {
          startGuide();
        }
      }, 500);

      return () => clearTimeout(timer);
    }
  }, [pages.length]);

  return (
    <div className="read-frame book-reader">
      {/* 頂部導航欄 */}
      <div className="read-top">
        <div className="left-group">
          <Link to={`/book/${doc_id}`} className="read-top-return">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 20 20"
              fill="none"
            >
              <path
                d="M4.51197 9.16631L9.44023 4.23851C9.76569 3.91308 9.7657 3.38543 9.44026 3.05999C9.11483 2.73456 8.5872 2.73456 8.26177 3.05999L1.65817 9.6635C1.57685 9.74482 1.53617 9.8514 1.53615 9.95791L1.53613 10.0417C1.53609 10.1484 1.57677 10.2551 1.65817 10.3365L8.25433 16.9356C8.58388 17.2653 9.12051 17.2598 9.44417 16.9243C9.75968 16.5973 9.75572 16.077 9.43439 15.7557L4.51155 10.833L18.3334 10.8333C18.7936 10.8333 19.1667 10.4602 19.1667 9.99998C19.1667 9.53975 18.7937 9.16666 18.3334 9.16665L4.51197 9.16631Z"
                fill="#2B2F36"
              />
            </svg>
            返回
          </Link>
          <div>
            <span>{docTitle}</span>
            <CollectionButton />
          </div>
        </div>
        <div className="read-top-user">
          <UserButton />
        </div>
      </div>

      <div className="supple-read-container">
        {/* 左側目錄樹 */}
        <button
          type="button"
          className="read-sidebar-toggle"
          aria-expanded={sidebarOpen}
          aria-controls="book-reader-directory"
          onClick={() => setSidebarOpen((open) => !open)}
        >
          目錄
        </button>
        <div id="book-reader-directory" className={`read-sidebar${sidebarOpen ? " is-open" : ""}`}>
          <h3>目錄</h3>
          <ul>
            {titles.map((title) => (
              <TitleNode
                key={title.title_id}
                node={title}
                pagesByTitle={pagesByTitle}
                selectedTitleId={selectedTitleId}
                onSelect={selectTitle}
              />
            ))}
          </ul>
        </div>

        {/* 右側文本框 */}
        <div className="supple-read-content-section">
          {/* 操作按鈕  & 麵包屑導航 */}
          <div className="mid-book-top">
            <div className="breadcrumb">
              <Link to="/BookResource" className="breadcrumb-link">
                資源瀏覽
              </Link>
              <span className="breadcrumb-separator">/</span>
              <Link to={`/book/${doc_id}`} className="breadcrumb-link">
                {docTitle}
              </Link>
              <span className="breadcrumb-separator">/</span>
              <span className="breadcrumb-current">
                {findTitleInTree(titles, selectedTitleId)?.title_name || ""}
              </span>
            </div>
            <div className="read-action-btns">
              <div className="read-action-switch">
                <Switch
                  checked={showAnnotations}
                  onChange={() => setShowAnnotations(!showAnnotations)}
                  className="custom-switch"
                />
                <span>顯示註疏</span>
              </div>

              <div className="read-action-switch">
                <Switch
                  checked={showImage}
                  onChange={() => setShowImage(!showImage)}
                  className="custom-switch"
                />
                <span>顯示書影</span>
              </div>

              <button
                onClick={() => setShowSearchFloat(true)}
                className="read-search-btn"
              >
                搜索
              </button>
            </div>
          </div>

          {/* 中間主要內容 */}
          <div className="mid-main-book">
            {/* 章節導航 */}
            <div className="read-chapter-nav">
              <button
                onClick={() => navigateToChapter("prev")}
                disabled={currentTitleIndex <= 0}
                className="read-chapter-nav-btn"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 16 10"
                  fill="none"
                >
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M10.8522 2.8261C11.2427 3.21662 11.2427 3.84979 10.8522 4.24031L7.08096 8.01155L10.8522 11.7828C11.2427 12.1733 11.2427 12.8065 10.8522 13.197C10.4617 13.5875 9.82851 13.5875 9.43798 13.197L4.95964 8.71865C4.56912 8.32813 4.56912 7.69496 4.95964 7.30444L9.43798 2.8261C9.82851 2.43557 10.4617 2.43557 10.8522 2.8261Z"
                    fill="#1C1F23"
                    fillOpacity="0.8"
                  />
                </svg>
                上一節
              </button>
              <div>
                {selectedTitleId && (
                  <span className="read-chapter-title">
                    {findTitleInTree(titles, selectedTitleId)?.title_name || ""}
                    {fromSearchResult && (
                      <span
                        className="search-jump-indicator"
                        style={{
                          fontSize: "12px",
                          color: "#1890ff",
                          marginLeft: "8px",
                          backgroundColor: "#e6f7ff",
                          padding: "2px 6px",
                          borderRadius: "4px",
                          fontWeight: "normal",
                        }}
                      >
                        從搜索跳轉
                      </span>
                    )}
                  </span>
                )}
              </div>
              <button
                onClick={() => navigateToChapter("next")}
                disabled={currentTitleIndex >= titleIdsInOrder.length - 1}
                className="read-chapter-nav-btn"
              >
                下一節
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 16 10"
                  fill="none"
                >
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M4.9594 13.197C4.56887 12.8065 4.56887 12.1733 4.9594 11.7828L8.73063 8.01155L4.9594 4.24031C4.56887 3.84979 4.56887 3.21662 4.9594 2.8261C5.34992 2.43557 5.98309 2.43557 6.37361 2.8261L10.852 7.30444C11.2425 7.69496 11.2425 8.32813 10.852 8.71865L6.37361 13.197C5.98309 13.5875 5.34992 13.5875 4.9594 13.197Z"
                    fill="#1C1F23"
                    fillOpacity="0.8"
                  />
                </svg>
              </button>
            </div>

            {/* 正文內容區域 */}
            <div className="read-content-main">
              {content ? (
                content.full_texts.length ? content.full_texts.map(renderTextParagraph) : <p>本頁暫無正文</p>
              ) : indexStatus === "error" || pageError ? (
                <p role="alert">
                  加載失敗{" "}
                  <button type="button" onClick={pageError ? retryPage : () => setIndexAttempt((n) => n + 1)}>
                    重試
                  </button>
                </p>
              ) : (
                <p role="status">{indexStatus === "ready" && !currentPage ? "暫無頁面" : "請等待加載"}</p>
              )}
            </div>
          </div>

          {/* 底部頁面導航 */}
          <div className="book-foot-pages">
            <button
              onClick={() => navigateToPage("prev")}
              disabled={currentPageInTitleIndex <= 0}
              className="read-page-nav-btn"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 16 13"
                fill="none"
              >
                <path
                  fillRule="evenodd"
                  clipRule="evenodd"
                  d="M10.8522 2.8261C11.2427 3.21662 11.2427 3.84979 10.8522 4.24031L7.08096 8.01155L10.8522 11.7828C11.2427 12.1733 11.2427 12.8065 10.8522 13.197C10.4617 13.5875 9.82851 13.5875 9.43798 13.197L4.95964 8.71865C4.56912 8.32813 4.56912 7.69496 4.95964 7.30444L9.43798 2.8261C9.82851 2.43557 10.4617 2.43557 10.8522 2.8261Z"
                  fill="#1C1F23"
                  fillOpacity="0.8"
                />
              </svg>
              上一頁
            </button>

            {/* 智能分頁按鈕 */}
            <div className="read-page-buttons">
              {generatePageButtons().map((pageIndex, index) => (
                <button
                  key={index}
                  onClick={() => jumpToPage(pageIndex)}
                  className={`read-page-btn ${
                    pageIndex === currentPageInTitleIndex
                      ? "read-page-current"
                      : ""
                  } ${pageIndex === "..." ? "read-page-ellipsis" : ""}`}
                  disabled={pageIndex === "..."}
                >
                  {pageIndex === "..." ? (
                    "..."
                  ) : (
                    <>
                      {currentTitlePages[pageIndex]?.page_number}
                      {currentTitlePages[pageIndex]?.page_type}
                    </>
                  )}
                </button>
              ))}
            </div>

            <button
              onClick={() => navigateToPage("next")}
              disabled={currentPageInTitleIndex >= currentTitlePages.length - 1}
              className="read-page-nav-btn"
            >
              下一頁
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 16 13"
                fill="none"
              >
                <path
                  fillRule="evenodd"
                  clipRule="evenodd"
                  d="M4.9594 13.197C4.56887 12.8065 4.56887 12.1733 4.9594 11.7828L8.73063 8.01155L4.9594 4.24031C4.56887 3.84979 4.56887 3.21662 4.9594 2.8261C5.34992 2.43557 5.98309 2.43557 6.37361 2.8261L10.852 7.30444C11.2425 7.69496 11.2425 8.32813 10.852 8.71865L6.37361 13.197C5.98309 13.5875 5.34992 13.5875 4.9594 13.197Z"
                  fill="#1C1F23"
                  fillOpacity="0.8"
                />
              </svg>
            </button>

            {/* 頁碼顯示和輸入區域 */}
            <div className="read-page-number-container">
              <div className="read-page-number" onClick={startPageEdit}>
                {isEditingPage ? (
                  <input
                    type="text"
                    value={pageInputValue}
                    onChange={handlePageInputChange}
                    onKeyDown={handlePageJump}
                    onBlur={() => {
                      setIsEditingPage(false);
                      setPageInputValue("");
                    }}
                    className="read-page-input"
                    autoFocus
                    placeholder={`${currentPage?.page_number || ""}${
                      currentPage?.page_type || ""
                    }`}
                  />
                ) : (
                  <span>
                    {currentPage && (
                      <>
                        {"跳轉至"}
                        {currentPage.page_number}
                        {currentPage.page_type}
                        {"頁"}
                      </>
                    )}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 書籤輸入框 */}
          {showNoteInput && (
            <>
              <div
                className="read-note-overlay"
                onClick={() => setShowNoteInput(false)}
              />
              <div className="read-note-popup">
                <h4>添加書籤</h4>
                <div className="read-note-input-group">
                  <textarea
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="請輸入書籤備註"
                  />
                </div>
                <div className="read-note-btns">
                  <button
                    onClick={handleAddBookmark}
                    disabled={isAddingBookmark}
                  >
                    {isAddingBookmark ? "提交中..." : "確認添加"}
                  </button>
                  <button onClick={() => setShowNoteInput(false)}>取消</button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* 右側圖片框 */}
        {showImage && content && (
          <>
            <div
              className="read-drag-handle"
              ref={dragHandleRef}
              onMouseDown={handleMouseDown}
            />
            <div
              className="read-image-container"
              style={{
                width: `${imageContainerWidth}px`,
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                overflowY: "auto",
              }}
            >
              {content.page_images && content.page_images.length > 0 ? (
                content.page_images.map((imgUrl, idx) => (
                  <img
                    key={idx}
                    src={imgUrl}
                    alt={`Page ${currentPage.page_number} - ${idx + 1}`}
                    style={{
                      maxWidth: "100%",
                      height: "auto",
                      maxHeight: "calc(100vh - 100px)",
                      marginBottom: "10px",
                    }}
                  />
                ))
              ) : (
                <div>暂无图片</div>
              )}
            </div>
          </>
        )}

        {/* 文本選中後的懸浮組件 */}
        {selectionData.show && (
          <div
            className="read-selection-popup"
            style={{
              left: `${selectionData.position.x}px`,
              top: `${selectionData.position.y}px`,
            }}
          >
            <button onClick={() => handleAction("comment")}>添加書籤</button>
            <button onClick={() => handleAction("search")}>異文檢索</button>
            <button onClick={() => handleAction("copy")}>複製</button>
          </div>
        )}

        {/* 浮窗搜索組件 */}
        <SearchFloatWindow
          isVisible={showSearchFloat}
          onClose={() => setShowSearchFloat(false)}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          searchMode={searchMode}
          setSearchMode={setSearchMode}
          onSearch={handleFloatSearch}
          searchResults={searchResults}
          currentResultIndex={currentResultIndex}
          onNavigateResult={handleFloatNavigateResult}
          isSearching={isSearching}
          searchError={searchError}
        />
      </div>
    </div>
  );
};

/* 左側目錄樹組件 */
const TitleNode = ({ node, pagesByTitle, selectedTitleId, onSelect }) => {
  const [expanded, setExpanded] = useState(false);
  const hasChildren = node.children.length > 0;
  const hasPages = Boolean(pagesByTitle[node.title_id]?.length);
  const isSelected = node.title_id === selectedTitleId;
  const toggle = () => setExpanded((open) => !open);

  return (
    <li>
      <div className="read-title-row">
        {hasChildren && (
          <button
            type="button"
            className="read-title-toggle"
            aria-label={expanded ? "收合子目錄" : "展開子目錄"}
            aria-expanded={expanded}
            onClick={toggle}
          >
            {expanded ? "▾" : "▸"}
          </button>
        )}
        <button
          type="button"
          onClick={hasPages ? () => onSelect(node.title_id) : toggle}
          disabled={!hasPages && !hasChildren}
          aria-current={isSelected ? "location" : undefined}
          className={`read-title-node ${isSelected ? "read-selected" : ""}`}
        >
          {node.title_name}
        </button>
      </div>
      {expanded && (
        <ul>
          {node.children.map((child) => (
            <TitleNode
              key={child.title_id}
              node={child}
              pagesByTitle={pagesByTitle}
              selectedTitleId={selectedTitleId}
              onSelect={onSelect}
            />
          ))}
        </ul>
      )}
    </li>
  );
};

export default ReadBook;

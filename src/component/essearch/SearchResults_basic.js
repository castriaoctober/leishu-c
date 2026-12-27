import React, { useEffect, useState } from "react";
import "./SearchResults.css";
import { useNavigate } from "react-router-dom";
const BasicSearchResults = ({
  results, activeTab, onTabChange, loading, initialState, children,
  onSearch, onVariantSearch, onMilvusSearch, onAdvancedSearch,
}) => {
  const [selectedItems, setSelectedItems] = useState([]);
  const initialType = initialState?.searchType || "basic";
  const [searchText, setSearchText] = useState(initialType === "basic" ? initialState?.searchQuery || "" : "");
  const [searchField, setSearchField] = useState(initialState?.searchField || "all_fields");
  const [variantQuery, setVariantQuery] = useState(initialType === "variant" ? initialState?.searchQuery || "" : "");
  const [milvusQuery, setMilvusQuery] = useState(initialType === "milvus" ? initialState?.searchQuery || "" : "");
  const [advancedQueries, setAdvancedQueries] = useState(initialState?.advancedQueries || [
    { field: "literature", value: "", operator: "AND" },
  ]);
  const [searchHistory, setSearchHistory] = useState([]); // 檢索歷史路徑
  const navigate = useNavigate();

  useEffect(() => { setSelectedItems([]); }, [results, activeTab]);

  // 高級檢索相關函數
  const handleAddQuery = () => {
    setAdvancedQueries([
      ...advancedQueries,
      { field: "literature", value: "", operator: "AND" },
    ]);
  };

  const handleRemoveQuery = (index) => {
    const newQueries = advancedQueries.filter((_, i) => i !== index);
    setAdvancedQueries(newQueries);
  };

  const handleQueryChange = (index, field, value) => {
    const newQueries = [...advancedQueries];
    newQueries[index] = { ...newQueries[index], [field]: value };
    setAdvancedQueries(newQueries);
  };

  const handleResetConditions = () => {
    setAdvancedQueries([{ field: "literature", value: "", operator: "AND" }]);
  };

  // 處理在結果中檢索
  const handleInResultsSearch = async () => {
    if (!searchText.trim()) return;

    // 添加到檢索歷史
    const newSearchItem = {
      field: searchField,
      query: searchText,
      type: activeTab
    };
    setSearchHistory([...searchHistory, newSearchItem]);

    // 執行在結果中檢索

    try {
      if (activeTab === "regular" && onSearch) {
        await onSearch({
          searchText: searchText,
          searchField: searchField,
          docIds: [...new Set(results.results.map((result) => result.doc_id))]
        });
      } else if (activeTab === "variant" && onVariantSearch) {
        await onVariantSearch(searchText);
      } else if (activeTab === "milvus" && onMilvusSearch) {
        await onMilvusSearch(searchText);
      }

      // 清空輸入框
      setSearchText("");
    } catch (error) {
      console.error("在結果中檢索失敗:", error);
    }
  };

  // 移除檢索歷史項並重新檢索
  const removeSearchHistoryItem = async (index) => {
    const newHistory = searchHistory.filter((_, i) => i !== index);
    setSearchHistory(newHistory);

    // 如果還有檢索歷史，重新執行檢索
    if (newHistory.length > 0) {
      const lastSearch = newHistory[newHistory.length - 1];

      try {
        if (lastSearch.type === "regular" && onSearch) {
          await onSearch({
            searchText: lastSearch.query,
            searchField: lastSearch.field
          });
        } else if (lastSearch.type === "variant" && onVariantSearch) {
          await onVariantSearch(lastSearch.query);
        } else if (lastSearch.type === "milvus" && onMilvusSearch) {
          await onMilvusSearch(lastSearch.query);
        }
      } catch (error) {
        console.error("重新檢索失敗:", error);
      }
    }
  };

  // 處理常規檢索
  const handleRegularSearch = async (e) => {
    e.preventDefault();
    if (!searchText.trim()) return;

    try {
      if (onSearch) {
        await onSearch({
          searchText: searchText,
          searchField: searchField
        });
      }
    } catch (error) {
      console.error("常規檢索失敗:", error);
    }
  };

  // 處理異文檢索
  const handleVariantSearchSubmit = async (e) => {
    e.preventDefault();
    if (!variantQuery.trim()) return;

    try {
      if (onVariantSearch) {
        await onVariantSearch(variantQuery);
      }
    } catch (error) {
      console.error("異文檢索失敗:", error);
    }
  };

  // 處理語義檢索
  const handleMilvusSearchSubmit = async (e) => {
    e.preventDefault();
    if (!milvusQuery.trim()) return;

    try {
      if (onMilvusSearch) {
        await onMilvusSearch(milvusQuery);
      }
    } catch (error) {
      console.error("語義檢索失敗:", error);
    }
  };

  // 處理高級檢索
  const handleAdvancedSearchSubmit = async (e) => {
    e.preventDefault();
    // 檢查是否至少有一個條件有值
    const hasValidQuery = advancedQueries.some(q => q.value.trim());
    if (!hasValidQuery) return;

    try {
      if (onAdvancedSearch) {
        await onAdvancedSearch({ queries: advancedQueries });
      }
    } catch (error) {
      console.error("高級檢索失敗:", error);
    }
  };

  // 生成檢索路徑
  const generateBreadcrumb = () => {
    if (searchHistory.length === 0) return [];

    const breadcrumbItems = [
      { label: "檢索條件", isLink: false, removable: false }
    ];

    // 添加檢索歷史
    searchHistory.forEach((item, index) => {
      const fieldMap = {
        "all_fields": "全字段",
        "full_text": "全文",
        "literature": "文獻名",
        "author": "作者",
        "title": "標題"
      };

      const fieldLabel = fieldMap[item.field] || "全字段";
      const label = `(${fieldLabel}) ${item.query}`;

      breadcrumbItems.push({
        label,
        isLink: true,
        removable: true,
        index: index
      });
    });

    return breadcrumbItems;
  };

  const renderHighlightedContent = (content, fallback = "無預覽內容") => {
    if (!content) return fallback;
    const entities = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#x27;": "'" };
    return content.split(/<span class="highlight">|<\/span>/g).map((part, index) => {
      const text = part.replace(/&(?:amp|lt|gt|quot|#x27);/g, (entity) => entities[entity]);
      return index % 2 ? <span key={index} className="highlight">{text}</span> : text;
    });
  };

  const toggleItemSelection = (index) => {
    const newSelectedItems = [...selectedItems];
    const itemIndex = newSelectedItems.indexOf(index);

    if (itemIndex === -1) {
      newSelectedItems.push(index);
    } else {
      newSelectedItems.splice(itemIndex, 1);
    }

    setSelectedItems(newSelectedItems);
  };

  // 函數：移除高亮標籤
  const removeHighlightTags = (text) => {
    if (!text) return text;
    return text
      .replace(/<span class="highlight">/g, '')
      .replace(/<\/span>/g, '');
  };

  const handleCompareClick = () => {
    if (selectedItems.length > 0) {
      const selectedResults = selectedItems.map((index) => {
        const originalResult = results.results[index];
        // 創建清理後的結果副本
        return {
          ...originalResult,
          doc_title: removeHighlightTags(originalResult.doc_title),
          title_name: removeHighlightTags(originalResult.title_name),
          author_name: removeHighlightTags(originalResult.author_name),
          author_org: removeHighlightTags(originalResult.author_org),
          full_text: removeHighlightTags(originalResult.full_text),
        };
      });

      console.log("傳遞給對比閱讀的清理後數據:", selectedResults);
      navigate("/compare", { state: { items: selectedResults } });
    }
  };

  // 添加跳轉到閱讀界面的函數
  const handleItemClick = (result) => {
    console.log("handleItemClick 組件接收到的 result:", result);

    if (result.doc_id) {
      console.log(`跳轉到文檔 ${result.doc_id}, 頁面詳細信息:`, {
        page_id: result.page_id,
        title_id: result.title_id,
        page_number: result.page_number,
        page_type: result.page_type,
        full_text_id: result.full_text_id
      });

      // 構建包含完整定位信息的state對象
      const navigationState = {
        page_id: result.page_id,
        title_id: result.title_id,
        page_number: result.page_number,
        page_type: result.page_type,
        full_text_id: result.full_text_id,  // 添加具體的文本ID
        highlight_text: result.full_text  // 添加預覽文本用於高亮定位
      };

      // 使用state對象進行導航
      navigate(`/book/${result.doc_id}/read`, { state: navigationState });
    } else {
      console.log("缺少doc_id，無法跳轉");
    }
  };

  const showBasicResults = activeTab === "regular" || activeTab === "advanced";
  const selection = showBasicResults && results?.results?.length ? selectedItems : [];

  return (
    <div className="search-results-page">
      <div className="search-content-container">
        {/* 頂部搜索區域 - 模仿首頁樣式 */}
        <div className="homepage-style-search">
        <div className="results-search-tabs">
          <div className="left-tabs">
            <div
              className={`results-tab ${activeTab === "regular" ? "active" : ""}`}
              onClick={() => onTabChange("regular")}
            >
              常規檢索
            </div>
            <div
              className={`results-tab ${activeTab === "variant" ? "active" : ""}`}
              onClick={() => onTabChange("variant")}
            >
              異文檢索
            </div>
            <div
              className={`results-tab ${activeTab === "milvus" ? "active" : ""}`}
              onClick={() => onTabChange("milvus")}
            >
              語義檢索
            </div>
            <div
              className={`results-tab ${activeTab === "advanced" ? "active" : ""}`}
              onClick={() => onTabChange("advanced")}
            >
              高級檢索
            </div>
          </div>
          <div className="results-search-history">
            <span className="results-history-icon">🕐</span>
            <span className="history-text">檢索歷史</span>
          </div>
        </div>
        {/* 根據不同標籤頁顯示不同的搜索界面 */}
        {activeTab === "regular" && (
          <form onSubmit={handleRegularSearch}>
            <div className="results-search-container">
              <select
                className="results-search-select"
                value={searchField}
                onChange={(e) => setSearchField(e.target.value)}
              >
                <option value="all_fields">搜全字段</option>
                <option value="full_text">全文</option>
                <option value="literature">文獻名</option>
                <option value="author">作者</option>
                <option value="title">標題</option>
              </select>
              <input
                type="text"
                placeholder="請輸入檢索內容"
                className="results-search-input"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}

              />
              <button
                type="button"
                className="results-search-in-btn"
                onClick={handleInResultsSearch}
                disabled={loading || !searchText.trim() || !results?.results?.length}
              >
                在結果中檢索
              </button>
              <button type="submit" className="results-search-button" disabled={loading}>
                {loading ? "檢索中..." : "檢索"}
              </button>
            </div>
          </form>
        )}

        {activeTab === "variant" && (
          <form onSubmit={handleVariantSearchSubmit}>
            <div className="results-variant-search-container">
              <textarea
                className="results-variant-search-textarea"
                value={variantQuery}
                onChange={(e) => setVariantQuery(e.target.value)}
                placeholder="輸入一段文字，系統將查找相似但不完全相同的文本片段"
              />
              <button type="submit" className="results-search-button" disabled={loading}>
                {loading ? "檢索中..." : "搜索"}
              </button>
            </div>
          </form>
        )}

        {activeTab === "milvus" && (
          <form onSubmit={handleMilvusSearchSubmit}>
            <div className="results-milvus-search-container">
              <textarea
                className="results-milvus-search-textarea"
                value={milvusQuery}
                onChange={(e) => setMilvusQuery(e.target.value)}
                placeholder="語義檢索利用向量數據庫查找語義相似的文本段落。&#10;輸入一段文字，系統將查找語義相近的文本片段，能夠發現更多潛在異文。"
              />
              <button type="submit" className="results-search-button" disabled={loading}>
                {loading ? "檢索中..." : "搜索"}
              </button>
            </div>
          </form>
        )}

        {activeTab === "advanced" && (
          <form onSubmit={handleAdvancedSearchSubmit}>
            <div className="results-advanced-search-container">
              {advancedQueries.map((query, index) => (
                <div key={index} className={`results-advanced-search-row ${index === 0 ? 'first-row' : ''}`}>
                  {index > 0 && (
                    <select
                      className="results-advanced-search-operator"
                      value={query.operator}
                      onChange={(e) =>
                        handleQueryChange(index, "operator", e.target.value)
                      }
                    >
                      <option value="AND">AND</option>
                      <option value="OR">OR</option>
                      <option value="NOT">NOT</option>
                    </select>
                  )}
                  <select
                    className="results-advanced-search-select"
                    value={query.field}
                    onChange={(e) =>
                      handleQueryChange(index, "field", e.target.value)
                    }
                  >
                    <option value="literature">文獻名</option>
                    <option value="author">作者</option>
                    <option value="title">標題</option>
                    <option value="full_text">全文</option>
                  </select>
                  <input
                    type="text"
                    className="results-advanced-search-input"
                    value={query.value}
                    onChange={(e) =>
                      handleQueryChange(index, "value", e.target.value)
                    }
                    placeholder="請輸入"
                  />
                  {advancedQueries.length > 1 && (
                    <button
                      type="button"
                      className="results-advanced-remove-condition"
                      onClick={() => handleRemoveQuery(index)}
                    >
                      <svg viewBox="0 0 24 24" fill="currentColor">
                        <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/>
                      </svg>
                    </button>
                  )}
                </div>
              ))}
              <div className="results-advanced-search-actions">
                <button
                  type="button"
                  className="results-advanced-add-condition"
                  onClick={handleAddQuery}
                >
                  + 添加條件
                </button>
                <button
                  type="button"
                  className="results-advanced-reset-condition"
                  onClick={handleResetConditions}
                >
                  重置條件
                </button>
                <button type="submit" className="results-search-button" disabled={loading}>
                  {loading ? "檢索中..." : "搜索"}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* 檢索路徑 - 只在有檢索歷史時顯示 */}
        {searchHistory.length > 0 && (
          <div className="search-breadcrumb">
            {generateBreadcrumb().map((item, index) => (
              <div key={index} className="search-breadcrumb-item">
                {index > 0 && <span className="search-breadcrumb-separator">〉</span>}
                {item.isLink ? (
                  <span className="search-breadcrumb-link">{item.label}</span>
                ) : (
                  <span className="search-breadcrumb-current">{item.label}</span>
                )}
                {item.removable && (
                  <button
                    className="search-breadcrumb-remove"
                    onClick={() => removeSearchHistoryItem(item.index)}
                    title="移除此檢索條件"
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {showBasicResults && !loading && (
        <div className="results-container-new">
          {results?.error ? (
            <p className="es-results-error" role="alert">{results.error}</p>
          ) : !results?.total ? (
            <p className="es-results-empty">{results ? "沒有找到匹配的結果" : "請輸入關鍵詞開始搜索"}</p>
          ) : (
            <>
        <div className="results-summary-new">
          共 {results.total} 條結果
        </div>

        {results.results.map((result, index) => {
          return (
            <div key={index} className="result-card-new">
              <div className="result-header-new">
                <h3 className="result-title-new" onClick={() => handleItemClick(result)} style={{ cursor: 'pointer' }}>
                  {renderHighlightedContent(result.doc_title, "無標題")}
                </h3>
                <div className="compare-section">
                  <input
                    type="checkbox"
                    checked={selectedItems.includes(index)}
                    onChange={() => toggleItemSelection(index)}
                    className="compare-checkbox-new"
                  />
                  <span className="compare-text-new">加入對比</span>
                </div>
              </div>

              <div className="result-meta-new">
                <span className="meta-item-new">朝代：{result.dynasty || "未知"}</span>
                <span className="meta-item-new">作者：{renderHighlightedContent(result.author_name, "未知")}</span>
                <span className="meta-item-new">類別：{result.doc_specific_category || "未知"}</span>
                <span className="meta-item-new">主題：{result.doc_theme || "未知"}</span>
              </div>

              <div className="result-content-new" onClick={() => handleItemClick(result)} style={{ cursor: 'pointer' }}>
                {renderHighlightedContent(result.full_text)}
              </div>
            </div>
          );
        })}
            </>
          )}
        </div>
      )}
      </div>
      {children}

      {/* 底部選擇欄 - 只在有選中項時顯示 */}
      {selection.length > 0 && (
        <div className="bottom-selection-bar">
          <div className="bottom-selection-content">
            <div className="selection-info">
              <span className="selection-text">已選擇</span>
              <span className="selection-count">{selectedItems.length}</span>
              <span className="selection-text">篇內容</span>
            </div>
            <div className="selection-actions">
              <button
                className="cancel-selection-btn"
                onClick={() => setSelectedItems([])}
              >
                <span className="cancel-selection-text">取消選擇</span>
              </button>
              <button
                className="start-compare-btn"
                onClick={handleCompareClick}
              >
                <span className="start-compare-text">開始對比閱讀</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BasicSearchResults;
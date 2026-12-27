import "./SearchResults.css";
import React, { useState } from "react";
import { useNavigate } from "react-router";

const VariantResults = ({ results, onCompare }) => {
  const [selectedItems, setSelectedItems] = useState([]);
  const navigate = useNavigate();

  const sanitizeHtml = (html) => {
    if (!html) return "";

    console.log("原始 HTML 內容:", html);

    // 直接返回原始 HTML，不進行任何轉義
    return html;
  };

  const renderHighlightedContent = (content) => {
    if (!content) {
      console.log("內容為空，返回默認提示");
      return "無預覽內容";
    }

    console.log("準備渲染的內容:", content);

    // 檢查內容中是否包含預期的高亮標籤
    const hasHighlightTags = content.includes('<span class="highlight">');
    console.log("內容是否包含高亮標籤:", hasHighlightTags);

    if (hasHighlightTags) {
      console.log("高亮標籤位置:", content.indexOf('<span class="highlight">'));
    }

    return (
      <div
        className="result-content"
        dangerouslySetInnerHTML={{ __html: content }}
      />
    );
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

  const handleCompareClick = () => {
    if (selectedItems.length > 0) {
      const selectedResults = selectedItems.map(
        (index) => results.results[index]
      );
      navigate("/compare", { state: { items: selectedResults } });
    }
  };

  // 添加跳轉到閱讀界面的函數
  const handleItemClick = (result) => {
    if (result.doc_id) {
      console.log(`跳轉到文檔 ${result.doc_id}, 頁面詳細信息:`, {
        page_id: result.page_id,
        title_id: result.title_id,
        page_number: result.page_number,
        page_type: result.page_type,
      });

      // 構建包含完整定位信息的state對象
      const navigationState = {
        page_id: result.page_id,
        title_id: result.title_id,
        page_number: result.page_number,
        page_type: result.page_type,
        full_text_id: result.full_text_id ?? result.fulltext_id,
      };

      // 使用state對象進行導航
      navigate(`/book/${result.doc_id}/read`, { state: navigationState });
    } else {
      console.log("缺少doc_id，無法跳轉");
    }
  };

  if (!results) {
    return (
      <div className="es-variant-empty">
        <p>請輸入要查找異文的文段</p>
      </div>
    );
  }

  if (results.error) {
    return (
      <div className="es-variant-error">
        <p>異文檢索出錯: {results.error}</p>
      </div>
    );
  }

  if (results.total === 0) {
    return (
      <div className="es-variant-empty">
        <p>沒有找到可能的異文</p>
      </div>
    );
  }

  return (
    <div className="search-results-page">
      <div className="search-content-container">
        {/* 檢索路徑 */}
        <div className="search-breadcrumb">
          <div className="search-breadcrumb-item">
            <span className="search-breadcrumb-current">檢索條件</span>
          </div>
          <div className="search-breadcrumb-item">
            <span className="search-breadcrumb-separator">〉</span>
            <span className="search-breadcrumb-current">...</span>
          </div>
          <div className="search-breadcrumb-item">
            <span className="search-breadcrumb-separator">〉</span>
            <span className="search-breadcrumb-current">(全字段) 所有惟自得</span>
          </div>
          <div className="search-breadcrumb-item">
            <span className="search-breadcrumb-separator">〉</span>
            <span className="search-breadcrumb-current">(全字段) 所有惟自得 · 延和數的部</span>
          </div>
          <div className="search-breadcrumb-item">
            <span className="search-breadcrumb-separator">〉</span>
            <span className="search-breadcrumb-current">(作者) 解縉</span>
          </div>
          <span className="search-breadcrumb-separator">✕</span>
        </div>

        {/* 結果統計 - 放在左側 */}
        <div className="results-summary-new">
          共 {results.total} 條結果
        </div>

        {results.results.map((result, index) => (
          <div key={index} className="result-item-new">
            <div className="result-header-new">
              <h3
                className="result-title-new"
                onClick={() => handleItemClick(result)}
                style={{ cursor: "pointer" }}
              >
                {result.doc_title || "無標題"}
              </h3>
              <div className="result-actions-new">
                <input
                  type="checkbox"
                  checked={selectedItems.includes(index)}
                  onChange={() => toggleItemSelection(index)}
                  className="result-checkbox-new"
                />
                <span className="add-to-compare-new">添加對比</span>
              </div>
            </div>

            <div className="result-meta-new">
              <span className="meta-item-new">類別：{result.category_type || "未知"}</span>
              <span className="meta-item-new">文檔類型：{result.doc_type || "未知"}</span>
              <span className="meta-item-new">朝代：{result.dynasty || "未知"}</span>
              <span className="meta-item-new">頁碼：{result.page_number || "未知"}</span>
              {result.score && (
                <span className="meta-item-new">
                  相似度：{typeof result.score === "number" ? result.score.toFixed(2) : result.score}
                </span>
              )}
            </div>

            <div className="result-content-new" onClick={() => handleItemClick(result)} style={{ cursor: 'pointer' }}>
              {renderHighlightedContent(result.content_preview || result.variant_text)}
            </div>
          </div>
        ))}

        {/* 底部選擇欄 - 只在有選中項時顯示 */}
        {selectedItems.length > 0 && (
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
    </div>
  );
};

export default VariantResults;

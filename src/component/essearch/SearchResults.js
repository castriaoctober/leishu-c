import React, { useState } from "react";
import "./SearchResults.css";
import { useNavigate } from "react-router-dom";

const SearchResults = ({ results }) => {
  const [selectedItems, setSelectedItems] = useState([]);
  const navigate = useNavigate();

  const sanitizeHtml = (html) => {
    if (!html) return "";
    
    // 首先進行HTML轉義
    let sanitized = html
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    
    // 處理使用em標籤高亮的情況
    sanitized = sanitized.replace(
      /&lt;em class='highlight'&gt;(.*?)&lt;\/em&gt;/g,
      '<span class="highlight">$1</span>'
    );
    
    // 處理使用span標籤顏色高亮的情況
    sanitized = sanitized.replace(
      /&lt;span style="color: red;"&gt;(.*?)&lt;\/span&gt;/g,
      '<span class="highlight">$1</span>'
    );
    
    return sanitized;
  };

  const renderHighlightedContent = (content) => {
    if (!content) return "無預覽內容";

    const sanitized = sanitizeHtml(content);
    return (
      <div
        className="result-content"
        dangerouslySetInnerHTML={{ __html: sanitized }}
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
        page_type: result.page_type
      });
      
      // 構建包含完整定位信息的state對象
      const navigationState = {
        page_id: result.page_id,
        title_id: result.title_id,
        page_number: result.page_number,
        page_type: result.page_type
      };
      
      // 使用state對象進行導航
      navigate(`/book/${result.doc_id}/read`, { state: navigationState });
    } else {
      console.log("缺少doc_id，無法跳轉");
    }
  };

  if (!results) {
    return <div className="es-results-empty">請輸入關鍵詞開始搜索</div>;
  }

  if (results.error) {
    return <div className="es-results-error">{results.error}</div>;
  }

  if (results.total === 0) {
    return <div className="es-results-empty">沒有找到匹配的結果</div>;
  }

  return (
    <div className="es-results-container">
      <div className="es-results-summary">找到 {results.total} 條結果</div>

      {results.results.map((result, index) => (
        <div key={index} className="es-result-item">
          <div className="es-result-header">
            <h3 className="es-result-title" onClick={() => handleItemClick(result)} style={{ cursor: 'pointer' }}>
              {renderHighlightedContent(result.document_title) || "無標題"}
            </h3>
            <input
              type="checkbox"
              checked={selectedItems.includes(index)}
              onChange={() => toggleItemSelection(index)}
              className="compare-checkbox"
            />
          </div>
          <div className="es-result-meta">
            <span>類別: {result.category_type || "未知"}</span>
            <span>文檔類型: {result.document_type || "未知"}</span>
            <span>頁碼: {result.page_number}</span>
            <span>相關度: {result.score.toFixed(2)}</span>
          </div>
          <div onClick={() => handleItemClick(result)} style={{ cursor: 'pointer' }}>
            {renderHighlightedContent(result.content_preview)}
          </div>
        </div>
      ))}

      <div className="compare-button-container">
        {selectedItems.length > 0 ? (
          <button onClick={handleCompareClick} className="compare-button">
            對比閱讀({selectedItems.length})
          </button>
        ) : (
          <div className="compare-hint">勾選小框以添加對比閱讀</div>
        )}
      </div>
    </div>
  );
};

export default SearchResults;

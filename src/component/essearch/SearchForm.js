import "./SearchForm.css";
import React, { useState } from "react";

const SearchForm = ({
  activeTab,
  setActiveTab,
  searchType,
  setSearchType,
  showContext,
  setShowContext,
  onSearch,
  onVariantSearch,
  onMilvusSearch,
  onBasicSearch,
  onAdvancedSearch,
  setSearchMode,
}) => {
  const [query, setQuery] = useState("");
  const [variantQuery, setVariantQuery] = useState("");
  const [milvusQuery, setMilvusQuery] = useState("");
  const [searchField, setSearchField] = useState("all_fields");
  const [searchText, setSearchText] = useState("");

  // 添加高級檢索相關的狀態
  const [advancedQueries, setAdvancedQueries] = useState([
    { field: "literature", value: "", operator: "AND" },
  ]);

  const handleSubmit = (e) => {
    e.preventDefault();
    console.log(
      "Submitting search with query:",
      searchText,
      "and searchField:",
      searchField
    );
    onBasicSearch({
      searchField,
      searchText: searchText,
    });
  };

  const handleVariantSubmit = (e) => {
    e.preventDefault();
    if (variantQuery.trim()) {
      onVariantSearch(variantQuery);
    } else {
      alert("請輸入要查找異文的文段");
    }
  };

  const handleMilvusSubmit = (e) => {
    e.preventDefault();
    if (milvusQuery.trim()) {
      onMilvusSearch(milvusQuery);
    } else {
      alert("請輸入要查找異文的文段");
    }
  };

  // 處理添加新的查詢條件
  const handleAddQuery = () => {
    setAdvancedQueries([
      ...advancedQueries,
      { field: "literature", value: "", operator: "AND" },
    ]);
  };

  // 處理刪除查詢條件
  const handleRemoveQuery = (index) => {
    const newQueries = advancedQueries.filter((_, i) => i !== index);
    setAdvancedQueries(newQueries);
  };

  // 處理查詢條件的更改
  const handleQueryChange = (index, field, value) => {
    const newQueries = [...advancedQueries];
    newQueries[index] = { ...newQueries[index], [field]: value };
    setAdvancedQueries(newQueries);
  };

  // 處理高級檢索提交
  const handleAdvancedSubmit = (e) => {
    e.preventDefault();
    const submitData = {
      queries: advancedQueries,
      // 不提供filters字段，讓EsSearch.js使用當前的filters狀態
    };
    console.log("高級檢索提交的數據結構:", submitData);
    onAdvancedSearch(submitData); // 調用 handleAdvancedSearch，由父組件處理篩選條件
  };

  return (
    <div className="es-scholar-container">
      <div className="es-scholar-tabs">
        <div
          className={`es-scholar-tab ${
            activeTab === "regular" ? "active" : ""
          }`}
          onClick={() => {
            setActiveTab("regular");
            setSearchMode("basic"); // 設置為基本檢索
          }}
        >
          常規檢索
        </div>
        <div
          className={`es-scholar-tab ${
            activeTab === "variant" ? "active" : ""
          }`}
          onClick={() => {
            setActiveTab("variant");
            setSearchMode("fuzzy"); // 設置為模糊檢索
          }}
        >
          異文檢索
        </div>
        <div
          className={`es-scholar-tab ${activeTab === "milvus" ? "active" : ""}`}
          onClick={() => {
            setActiveTab("milvus");
            setSearchMode("milvus"); // 設置為milvus異文檢索
          }}
        >
          語義檢索
        </div>
        <div
          className={`es-scholar-tab ${
            activeTab === "advanced" ? "active" : ""
          }`}
          onClick={() => {
            setActiveTab("advanced");
            setSearchMode("fulltext"); // 設置為全文檢索
          }}
        >
          高級檢索
        </div>
      </div>

      <div className="es-scholar-content">
        {activeTab === "regular" ? (
          <form onSubmit={handleSubmit}>
            <div className="search-field-container">
              <select
                className="search-field-select"
                value={searchField}
                onChange={(e) => setSearchField(e.target.value)}
              >
                <option value="all_fields">全字段</option>
                <option value="full_text">全文</option>
                <option value="literature">文獻名</option>
                <option value="author">作者</option>
                <option value="title">標題</option>
              </select>
              <input
                type="text"
                className="es-scholar-input"
                value={searchText}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  console.log("searchText updated:", e.target.value);
                }}
                placeholder="請輸入檢索內容"
              />
            </div>

            <button type="submit" className="es-scholar-submit">
              搜索
            </button>
          </form>
        ) : activeTab === "variant" ? (
          <form onSubmit={handleVariantSubmit}>
            <p className="es-scholar-hint">
              異文檢索幫助您查找可能存在異文的段落。輸入一段文字，系統將查找相似但不完全相同的文本片段。
            </p>

            <div className="es-scholar-form-group">
              <textarea
                className="es-scholar-input es-scholar-textarea"
                rows="3"
                value={variantQuery}
                onChange={(e) => setVariantQuery(e.target.value)}
                placeholder="輸入要查找異文的文段..."
              />
            </div>

            <button type="submit" className="es-scholar-submit">
              查找異文
            </button>
          </form>
        ) : activeTab === "milvus" ? (
          <form onSubmit={handleMilvusSubmit}>
            <p className="es-scholar-hint">
              語義檢索利用向量數據庫查找語義相似的文本段落。輸入一段文字，系統將查找語義相近的文本片段，能夠發現更多潛在異文。
            </p>

            <div className="es-scholar-form-group">
              <textarea
                className="es-scholar-input es-scholar-textarea"
                rows="3"
                value={milvusQuery}
                onChange={(e) => setMilvusQuery(e.target.value)}
                placeholder="輸入要查找的文段（1-4句，建議句子少而精確）..."
              />
            </div>

            <button type="submit" className="es-scholar-submit">
              向量檢索
            </button>
          </form>
        ) : (
          <form onSubmit={handleAdvancedSubmit}>
            <p className="es-scholar-hint">
              高級檢索支持組合多個關鍵詞和條件，更精準地查找需要的內容。您可以添加多個查詢條件並設置它們之間的關係。
            </p>

            {advancedQueries.map((query, index) => (
              <div key={index} className="advanced-query-row">
                {index > 0 && (
                  <select
                    className="advanced-operator"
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
                  className="advanced-field"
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
                  className="advanced-input"
                  value={query.value}
                  onChange={(e) =>
                    handleQueryChange(index, "value", e.target.value)
                  }
                  placeholder="輸入查詢關鍵詞..."
                />

                {advancedQueries.length > 1 && (
                  <button
                    type="button"
                    className="advanced-remove"
                    onClick={() => handleRemoveQuery(index)}
                    title="移除此條件"
                  >
                    －
                  </button>
                )}
              </div>
            ))}

            <div className="advanced-actions">
              <button
                type="button"
                className="advanced-add"
                onClick={handleAddQuery}
              >
                ＋ 添加條件
              </button>
              <button type="submit" className="es-scholar-submit">
                高級搜索
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default SearchForm;

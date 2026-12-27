import React, { useState, useEffect } from "react";
import "./SearchPage.css";
import { useSearchParams } from "react-router-dom";

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;

function SearchPage() {
  const [searchResults, setSearchResults] = useState([]);
  const [searchParams] = useSearchParams();
  const query = searchParams.get("query");

  useEffect(() => {
    if (query) {
      performSearch(query);
    }
  }, [query]);

  const performSearch = async (searchQuery) => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/read/search/?query=${encodeURIComponent(searchQuery)}`
      );
      if (!response.ok) {
        throw new Error("請求失敗");
      }
      const data = await response.json();
      setSearchResults(data);
    } catch (error) {
      console.error("檢索失敗：", error);
    }
  };

  return (
    <div className="search-page">
      <div className="left-section-container">
        <RadioSelector setSearchResults={setSearchResults} />
        <FacetedSearch />
      </div>
      <div className="right-section-container">
        <SearchResult results={searchResults} />
      </div>
    </div>
  );
}

// 檢索框組件
function RadioSelector({ setSearchResults }) {
  const [searchType, setSearchType] = useState("布爾檢索");
  const [searchQuery, setSearchQuery] = useState("");
  const handleRadioChange = (event) => {
    setSearchType(event.target.value);
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    try {
      const response = await fetch(
        `${API_BASE_URL}/read/search/?query=${encodeURIComponent(searchQuery)}`
      );
      if (!response.ok) {
        throw new Error("請求失敗");
      }
      const data = await response.json();
      setSearchResults(data);
    } catch (error) {
      console.error("檢索失敗：", error);
    }
  };

  return (
    <div className="radio-selector-container">
      <div className="selector-container">
        <form>
          <label>
            <input
              type="radio"
              name="radio"
              value="布爾檢索"
              checked={searchType === "布爾檢索"}
              onChange={handleRadioChange}
            />
            <span>布爾檢索</span>
          </label>
          <label>
            <input
              type="radio"
              name="radio"
              value="模糊檢索"
              checked={searchType === "模糊檢索"}
              onChange={handleRadioChange}
            />
            <span>模糊檢索</span>
          </label>
          <label>
            <input
              type="radio"
              name="radio"
              value="異文查詢"
              checked={searchType === "異文查詢"}
              onChange={handleRadioChange}
            />
            <span>異文查詢</span>
          </label>
        </form>
      </div>
      <div className="selector-search-container">
        <RadioSearch
          searchType={searchType}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          onSearch={handleSearch}
        />
      </div>
    </div>
  );
}

function RadioSearch({ searchType, searchQuery, setSearchQuery, onSearch }) {
  return (
    <div className="search-container">
      <form onSubmit={onSearch}>
        <input
          type="text"
          name="text"
          className="search-input"
          placeholder="search..."
          autoComplete="off"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <button type="submit" className="btn">
          <span className="btn-text-one">檢索</span>
          <span className="btn-text-two">Click me!</span>
        </button>
      </form>
    </div>
  );
}

function HighlightedText({ text, matches }) {
  if (!matches || matches.length === 0) {
    return <span>{text}</span>;
  }

  const segments = [];
  let lastEnd = 0;

  matches.forEach((match, index) => {
    // 添加匹配前的文本
    if (match.start > lastEnd) {
      segments.push(
        <span key={`text-${index}`}>
          {text.substring(lastEnd, match.start)}
        </span>
      );
    }
    // 添加高亮的匹配文本
    segments.push(
      <span key={`highlight-${index}`} className="highlight">
        {text.substring(match.start, match.end)}
      </span>
    );
    lastEnd = match.end;
  });

  // 添加最後一個匹配之後的文本
  if (lastEnd < text.length) {
    segments.push(<span key={`text-last`}>{text.substring(lastEnd)}</span>);
  }

  return <>{segments}</>;
}

function SearchResult({ results }) {
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedItems, setSelectedItems] = useState([]);
  const itemsPerPage = 5;

  if (!results || results.length === 0) {
    return (
      <div className="search-result-container">
        <h3>檢索結果</h3>
        <p>暫無搜索結果</p>
      </div>
    );
  }

  // 計算當前頁的數據
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = results.slice(indexOfFirstItem, indexOfLastItem);

  // 處理 Toggle 選擇
  const handleToggle = (id) => {
    if (selectedItems.includes(id)) {
      setSelectedItems(selectedItems.filter((item) => item !== id));
    } else {
      setSelectedItems([...selectedItems, id]);
    }
  };

  // 處理翻頁
  const handlePageChange = (page) => {
    setCurrentPage(page);
  };

  return (
    <div className="search-result-container">
      <h3>檢索結果</h3>
      <div className="card-list">
        {currentItems.map((item) => (
          <div
            key={item.doc_id}
            className="card-box"
            onMouseEnter={(e) => e.currentTarget.classList.add("hover")}
            onMouseLeave={(e) => e.currentTarget.classList.remove("hover")}
          >
            <h4>{item.doc_title}</h4>
            <div className="content-preview">
              {item.texts.slice(0, 1).map((text, index) => (
                <p key={index}>
                  <span className="page-info">第 {text.page_number} 頁：</span>
                  <HighlightedText
                    text={text.full_text}
                    matches={text.matches}
                  />
                </p>
              ))}
              {item.texts.length > 1 && (
                <p className="more-results">
                  還有 {item.texts.length - 1} 處匹配結果...
                </p>
              )}
            </div>
            <div className="toggle-container">
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={selectedItems.includes(item.doc_id)}
                  onChange={() => handleToggle(item.doc_id)}
                />
                <span className="slider"></span>
              </label>
            </div>
          </div>
        ))}
      </div>
      {/* 分頁控件 */}
      <div className="pagination">
        {Array.from({ length: Math.ceil(results.length / itemsPerPage) }).map(
          (_, index) => (
            <button
              key={index}
              onClick={() => handlePageChange(index + 1)}
              className={currentPage === index + 1 ? "active" : ""}
            >
              {index + 1}
            </button>
          )
        )}
      </div>
    </div>
  );
}

//分面組件
function FacetedSearch() {
  return (
    <div className="faceted-search-container">
      <p>分面選擇組件</p>
    </div>
  );
}

export default SearchPage;

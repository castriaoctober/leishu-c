import React, { useState, useEffect } from "react";
import axios from "axios";
import "./BookResource.css";
import { Link } from "react-router-dom";

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;

export default function BookResource() {
  // 篩選相關狀態
  const [dynasties, setDynasties] = useState([]);
  const [categoryTree, setCategoryTree] = useState([]);
  const [selectedDynasty, setSelectedDynasty] = useState("");
  const [selectedCategory, setSelectedCategory] = useState({
    type: "",
    specific: "",
  });

  // 書籍數據
  const [mainBooks, setMainBooks] = useState([]);
  const [supplementBooks, setSupplementBooks] = useState([]);
  // 分頁狀態
  const [mainPage, setMainPage] = useState(1);
  const [suppPage, setSuppPage] = useState(1);
  const itemsPerPage = 12;

  // 16個朝代
  const DYNASTY_LIST = [
    "先秦",
    "秦",
    "漢",
    "三國",
    "晉",
    "南北朝",
    "隋",
    "唐",
    "五代十國",
    "宋",
    "元",
    "明",
    "清",
    "民國",
    "近現代",
    "當代",
  ];

  // 展開/收起狀態（key為節點value，值為bool）
  const [categoryExpand, setCategoryExpand] = useState({});

  // 加載篩選項
  useEffect(() => {
    axios
      .get(`${API_BASE_URL}/read/stats/dynasty/`)
      .then((res) => setDynasties(res.data));
    axios
      .get(`${API_BASE_URL}/read/category-tree/`)
      .then((res) => setCategoryTree(res.data));
  }, []);

  // 加載書籍數據
  useEffect(() => {
    const params = {};
    if (selectedDynasty) params.dynasty = selectedDynasty;
    if (typeof selectedCategory.type === "boolean") {
      params.category_type = selectedCategory.type;
    }
    if (selectedCategory.specific)
      params.doc_specific_category = selectedCategory.specific;
    axios.get(`${API_BASE_URL}/read/docs/`, { params }).then((res) => {
      setMainBooks(res.data.main_books || []);
      setSupplementBooks(res.data.supplement_books || []);
      setMainPage(1);
      setSuppPage(1);
    });
  }, [selectedDynasty, selectedCategory]);

  // 重置篩選
  const handleReset = () => {
    setSelectedDynasty("");
    setSelectedCategory({ type: "", specific: "" });
  };

  // 類書分類radio組渲染
  const renderCategoryRadioTree = (tree, parentPath = []) => (
    <ul className="category-radio-tree">
      {tree.map((node) => {
        const path = [...parentPath, node.value];
        const isExpanded = categoryExpand[node.value] ?? true; // 默認展開
        const hasChildren = !!node.children;
        // 判斷選中：選中路徑等於當前節點路徑
        const isSelected =
          JSON.stringify(selectedCategory.path) === JSON.stringify(path);
        return (
          <li
            key={node.value}
            className={`category-radio-node level${path.length}`}
          >
            <div className="category-radio-row">
              {hasChildren && (
                <span
                  className={`category-radio-arrow${
                    isExpanded ? " expanded" : ""
                  }`}
                  onClick={() =>
                    setCategoryExpand((e) => ({
                      ...e,
                      [node.value]: !isExpanded,
                    }))
                  }
                />
              )}
              <label className="category-radio-label">
                <input
                  type="radio"
                  name="category"
                  checked={isSelected}
                  onChange={() =>
                    setSelectedCategory({
                      path,
                      type: path[0],
                      specific: path[1] || "",
                    })
                  }
                />
                <span className="category-radio-custom" />
                <span>{node.name}</span>
              </label>
            </div>
            {hasChildren && isExpanded && (
              <div className="category-radio-children">
                {renderCategoryRadioTree(node.children, path)}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );

  // 朝代radio組渲染
  const renderDynastyRadios = () => (
    <div className="radio-group">
      {DYNASTY_LIST.map((d) => (
        <label key={d} className="radio-label">
          <input
            type="radio"
            name="dynasty"
            value={d}
            checked={selectedDynasty === d}
            onChange={() => setSelectedDynasty(selectedDynasty === d ? "" : d)}
          />
          <span className="radio-custom" />
          <span>{d}</span>
        </label>
      ))}
    </div>
  );

  // 分頁數據
  const mainBooksPage = mainBooks.slice(
    (mainPage - 1) * itemsPerPage,
    mainPage * itemsPerPage
  );
  const suppBooksPage = supplementBooks.slice(
    (suppPage - 1) * itemsPerPage,
    suppPage * itemsPerPage
  );

  // 生成要顯示的頁碼數組
  const getPageNumbers = (totalPages, currentPage) => {
    const pages = [];
    const maxVisiblePages = 5; // 最多顯示5個頁碼按鈕

    if (totalPages <= maxVisiblePages) {
      // 如果總頁數少於等於5頁，顯示所有頁碼
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      // 計算起始和結束頁碼
      let start = Math.max(1, currentPage - 2);
      let end = Math.min(totalPages, currentPage + 2);

      // 確保顯示5個頁碼
      if (currentPage <= 3) {
        end = maxVisiblePages;
      } else if (currentPage >= totalPages - 2) {
        start = totalPages - maxVisiblePages + 1;
      }

      // 總是顯示第一頁
      if (start > 1) {
        pages.push(1);
        if (start > 2) {
          pages.push("...");
        }
      }

      // 添加中間頁碼
      for (let i = start; i <= end; i++) {
        pages.push(i);
      }

      // 總是顯示最後一頁
      if (end < totalPages) {
        if (end < totalPages - 1) {
          pages.push("...");
        }
        pages.push(totalPages);
      }
    }

    return pages;
  };

  return (
    <div className="book-resource-container">
      {/* 左側篩選欄 */}
      <div className="filter-sidebar">
        <div className="filter-header">
          <h3 className="filter-title">篩選</h3>
          <button className="reset-btn" onClick={handleReset}>
            重置篩選
          </button>
        </div>
        <div className="filter-section">
          <div className="filter-section-title">朝代分佈</div>
          {renderDynastyRadios()}
        </div>
        <div className="filter-section">
          <div className="filter-section-title">類書分類</div>
          {renderCategoryRadioTree(categoryTree)}
        </div>
      </div>

      {/* 右側書籍展示欄 */}
      <div className="books-display">
        <div className="books-section">
          <h3>類書</h3>
          <div className="books-grid">
            {mainBooksPage.map((book) => (
              <div key={book.doc_id} className="book-card">
                <Link to={`/book/${book.doc_id}`}>
                  <div className="book-title">{book.doc_title}</div>
                  <div className="book-meta">朝代: {book.dynasty}</div>
                </Link>
              </div>
            ))}
          </div>
          <div className="book-resource-pagination">
            <button
              onClick={() => setMainPage(mainPage - 1)}
              disabled={mainPage === 1}
              className="page-btn"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="10"
                height="10"
                viewBox="0 0 20 20"
                fill="none"
              >
                <path
                  fill-rule="evenodd"
                  clip-rule="evenodd"
                  d="M13.5652 3.53286C14.0533 4.02102 14.0533 4.81248 13.5652 5.30063L8.85114 10.0147L13.5652 14.7287C14.0533 15.2169 14.0533 16.0083 13.5652 16.4965C13.077 16.9846 12.2856 16.9846 11.7974 16.4965L6.19949 10.8986C5.71134 10.4104 5.71134 9.61895 6.19949 9.13079L11.7974 3.53286C12.2856 3.04471 13.077 3.04471 13.5652 3.53286Z"
                  fill="#1C1F23"
                  fill-opacity="0.35"
                />
              </svg>
            </button>

            {getPageNumbers(
              Math.ceil(mainBooks.length / itemsPerPage),
              mainPage
            ).map((number, index) =>
              number === "..." ? (
                <span key={`ellipsis-${index}`} className="page-ellipsis">
                  ...
                </span>
              ) : (
                <button
                  key={number}
                  onClick={() => setMainPage(number)}
                  className={`page-btn ${mainPage === number ? "active" : ""}`}
                >
                  {number}
                </button>
              )
            )}

            <button
              onClick={() => setMainPage(mainPage + 1)}
              disabled={mainPage === Math.ceil(mainBooks.length / itemsPerPage)}
              className="page-btn"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="10"
                height="10"
                viewBox="0 0 20 20"
                fill="none"
              >
                <path
                  fill-rule="evenodd"
                  clip-rule="evenodd"
                  d="M6.19937 16.4965C5.71121 16.0083 5.71121 15.2169 6.19937 14.7287L10.9134 10.0147L6.19937 5.30063C5.71121 4.81248 5.71121 4.02102 6.19937 3.53286C6.68752 3.04471 7.47898 3.04471 7.96714 3.53286L13.5651 9.13079C14.0532 9.61895 14.0532 10.4104 13.5651 10.8986L7.96714 16.4965C7.47898 16.9846 6.68752 16.9846 6.19937 16.4965Z"
                  fill="#6B7075"
                />
              </svg>
            </button>
          </div>
        </div>

        <div className="books-section">
          <h3>輯佚</h3>
          <div className="books-grid">
            {suppBooksPage.map((book) => (
              <div key={book.doc_id} className="book-card">
                <Link to={`/supplementbook/${book.doc_id}`}>
                  <div className="book-title">{book.doc_title}</div>
                </Link>
              </div>
            ))}
          </div>
          <div className="book-resource-pagination">
            <button
              onClick={() => setSuppPage(suppPage - 1)}
              disabled={suppPage === 1}
              className="page-btn"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="10"
                height="10"
                viewBox="0 0 20 20"
                fill="none"
              >
                <path
                  fill-rule="evenodd"
                  clip-rule="evenodd"
                  d="M13.5652 3.53286C14.0533 4.02102 14.0533 4.81248 13.5652 5.30063L8.85114 10.0147L13.5652 14.7287C14.0533 15.2169 14.0533 16.0083 13.5652 16.4965C13.077 16.9846 12.2856 16.9846 11.7974 16.4965L6.19949 10.8986C5.71134 10.4104 5.71134 9.61895 6.19949 9.13079L11.7974 3.53286C12.2856 3.04471 13.077 3.04471 13.5652 3.53286Z"
                  fill="#1C1F23"
                  fill-opacity="0.35"
                />
              </svg>
            </button>

            {getPageNumbers(
              Math.ceil(supplementBooks.length / itemsPerPage),
              suppPage
            ).map((number, index) =>
              number === "..." ? (
                <span key={`ellipsis-${index}`} className="page-ellipsis">
                  ...
                </span>
              ) : (
                <button
                  key={number}
                  onClick={() => setSuppPage(number)}
                  className={`page-btn ${suppPage === number ? "active" : ""}`}
                >
                  {number}
                </button>
              )
            )}

            <button
              onClick={() => setSuppPage(suppPage + 1)}
              disabled={
                suppPage === Math.ceil(supplementBooks.length / itemsPerPage)
              }
              className="page-btn"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="10"
                height="10"
                viewBox="0 0 20 20"
                fill="none"
              >
                <path
                  fill-rule="evenodd"
                  clip-rule="evenodd"
                  d="M6.19937 16.4965C5.71121 16.0083 5.71121 15.2169 6.19937 14.7287L10.9134 10.0147L6.19937 5.30063C5.71121 4.81248 5.71121 4.02102 6.19937 3.53286C6.68752 3.04471 7.47898 3.04471 7.96714 3.53286L13.5651 9.13079C14.0532 9.61895 14.0532 10.4104 13.5651 10.8986L7.96714 16.4965C7.47898 16.9846 6.68752 16.9846 6.19937 16.4965Z"
                  fill="#6B7075"
                />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

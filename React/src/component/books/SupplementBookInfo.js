import React, { useState, useEffect } from "react";
import axios from "axios";
import { useParams, Link } from "react-router-dom";
import "./SupplementBookInfo.css";

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;

const BookInfo = () => {
  const { doc_id } = useParams();
  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [originBooks, setOriginBooks] = useState([]);
  const [relatedBooks, setRelatedBooks] = useState([]);
  const [filteredRelatedBooks, setFilteredRelatedBooks] = useState([]);
  const [selectedOriginId, setSelectedOriginId] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [booksPerPage] = useState(18);
  const [pageInput, setPageInput] = useState("");

  // 獲取來源類書信息
  const fetchOriginBooks = async () => {
    try {
      const response = await axios.get(
        `${API_BASE_URL}/read/books/${doc_id}/origins/`
      );
      setOriginBooks(response.data.data.origin_books);

      // 默認選擇第一個來源類書並加載其同源引書
      if (response.data.data.origin_books.length > 0) {
        const firstOrigin = response.data.data.origin_books[0];
        setSelectedOriginId(firstOrigin.doc_id);
        fetchRelatedBooks(doc_id, firstOrigin.doc_id);
      }
    } catch (err) {
      console.error("獲取來源類書失敗:", err);
    }
  };

  // 獲取同源引書
  const fetchRelatedBooks = async (currentDocId, originId) => {
    try {
      const response = await axios.get(`${API_BASE_URL}/read/books/related/`, {
        params: {
          current_doc_id: currentDocId,
          origin_id: originId,
        },
      });
      setRelatedBooks(response.data.data);
      setFilteredRelatedBooks(response.data.data); // Initialize filtered books
      setCurrentPage(1);
      setPageInput("");
      setSearchTerm(""); // Reset search term when related books change
    } catch (err) {
      console.error("獲取同源引書失敗:", err);
    }
  };

  // 檢索篩選
  useEffect(() => {
    if (searchTerm.trim() === "") {
      setFilteredRelatedBooks(relatedBooks);
    } else {
      const filtered = relatedBooks.filter((book) =>
        book.doc_title.toLowerCase().includes(searchTerm.toLowerCase())
      );
      setFilteredRelatedBooks(filtered);
    }
    setCurrentPage(1); // Reset to first page when filtering
  }, [searchTerm, relatedBooks]);

  // 處理來源類書點擊
  const handleOriginClick = (originId) => {
    setSelectedOriginId(originId);
    fetchRelatedBooks(doc_id, originId);
  };

  useEffect(() => {
    const fetchBookData = async () => {
      try {
        // 獲取書籍基本信息
        const bookResponse = await axios.get(
          `${API_BASE_URL}/read/docs/${doc_id}/`
        );
        setBook(bookResponse.data);

        // 獲取來源類書信息
        await fetchOriginBooks();

        setLoading(false);
      } catch (err) {
        setError(err.response?.data?.error || "加載失敗");
        setLoading(false);
      }
    };

    fetchBookData();
  }, [doc_id]);

  // Pagination logic
  const indexOfLastBook = currentPage * booksPerPage;
  const indexOfFirstBook = indexOfLastBook - booksPerPage;
  const currentBooks = filteredRelatedBooks.slice(
    indexOfFirstBook,
    indexOfLastBook
  );
  const totalPages = Math.ceil(filteredRelatedBooks.length / booksPerPage);

  // Change page
  const paginate = (pageNumber) => {
    if (pageNumber > 0 && pageNumber <= totalPages) {
      setCurrentPage(pageNumber);
      setPageInput("");
    }
  };

  // Handle page input change
  const handlePageInputChange = (e) => {
    const value = e.target.value;
    if (value === "" || (Number(value) > 0 && Number(value) <= totalPages)) {
      setPageInput(value);
    }
  };

  // Handle page jump
  const handlePageJump = (e) => {
    e.preventDefault();
    if (pageInput && Number(pageInput) > 0 && Number(pageInput) <= totalPages) {
      setCurrentPage(Number(pageInput));
      setPageInput("");
    }
  };

  // Generate page numbers to display
  const getPageNumbers = () => {
    const pages = [];
    const maxVisiblePages = 5; // Maximum number of page buttons to show

    if (totalPages <= maxVisiblePages) {
      // Show all pages if total pages is less than maxVisiblePages
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      // Show first, last, and pages around current page
      const half = Math.floor(maxVisiblePages / 2);
      let start = currentPage - half;
      let end = currentPage + half;

      if (start < 1) {
        start = 1;
        end = maxVisiblePages;
      }

      if (end > totalPages) {
        end = totalPages;
        start = totalPages - maxVisiblePages + 1;
      }

      // Always show first page
      if (start > 1) {
        pages.push(1);
        if (start > 2) {
          pages.push("...");
        }
      }

      // Add middle pages
      for (let i = start; i <= end; i++) {
        if (i > 0 && i <= totalPages) {
          pages.push(i);
        }
      }

      // Always show last page
      if (end < totalPages) {
        if (end < totalPages - 1) {
          pages.push("...");
        }
        pages.push(totalPages);
      }
    }

    return pages;
  };

  if (loading)
    return <div className="supple-info-loading-state">加載中...</div>;
  if (error) return <div className="supple-info-error-state">{error}</div>;
  if (!book) return null;

  return (
    <div className="supple-book-info-container">
      <div className="book-info-nav">
        <div className="breadcrumb">
          <Link to="/BookResource" className="breadcrumb-link">
            資源瀏覽
          </Link>
          <span className="breadcrumb-separator">/</span>
          <span className="breadcrumb-current">
            <span className="breadcrumb-link">{book.doc_title}</span>
          </span>
        </div>
      </div>
      <div className="supple-info-book-title">
        {book.doc_title}
        <div className="info-action-links">
          <Link
            to={`/supplementbook/${book.doc_id}/read`}
            className="info-read-link"
          >
            閱讀原文
          </Link>
        </div>
      </div>
      <div className="supple-info-middle-section">
        <div className="supple-info">
          <h3 className="info-section-title">基本信息</h3>
          <div className="supple-info-meta-section">
            <p className="supple-info-meta-item">
              <span className="supple-info-meta-label">朝代</span>
              {book.dynasty}
            </p>
            <p className="supple-info-meta-item">
              <span className="supple-info-meta-label">分類</span>
              {book.doc_specific_category}
            </p>
            <p className="supple-info-meta-item">
              <span className="supple-info-meta-label">類型</span>
              {book.doc_style}
            </p>
            <p className="supple-info-meta-item">
              <span className="supple-info-meta-label">編纂時間</span>
              {book.compilation_time}
            </p>
            <p className="supple-info-meta-item">
              <span className="supple-info-meta-label">印刷時間</span>
              {book.printing_time}
            </p>
            <p className="supple-info-meta-item">
              <span className="supple-info-meta-label">出版時間</span>
              {book.publication_time}
            </p>
            <p className="supple-info-meta-item">
              <span className="supple-info-meta-label">書籍類型</span>
              {book.doc_type ? "主書籍" : "輯佚"}
            </p>
            <p className="supple-info-meta-item">
              <span className="supple-info-meta-label">元數據來源</span>
              {book.source}
            </p>
          </div>
        </div>
        <div className="supple-info-down">
          {/* 來源類書部分 */}
          <div className="supple-info-origin-section">
            <h3 className="info-section-title">來源類書</h3>
            {originBooks.length > 0 ? (
              <ul className="supple-info-origin-list">
                {originBooks.map((origin) => (
                  <li
                    key={origin.doc_id}
                    className={`supple-info-origin-item ${
                      selectedOriginId === origin.doc_id ? "active" : ""
                    }`}
                    onClick={() => handleOriginClick(origin.doc_id)}
                  >
                    {origin.doc_title}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="supple-info-no-data">暫無來源類書信息</p>
            )}
          </div>

          {/* 同源引書部分 */}
          <div className="supple-info-related-section">
            <div className="supple-info-related-header">
              <h3 className="info-section-title">
                同源引書
                {selectedOriginId &&
                  originBooks.find((o) => o.doc_id === selectedOriginId) && (
                    <span className="supple-info-origin-hint">
                      {/* {
                        originBooks.find((o) => o.doc_id === selectedOriginId)
                          .doc_title
                      } */}
                    </span>
                  )}
              </h3>
              <div className="supple-info-search-box">
                <span className="supple-info-search-icon"></span>
                <input
                  type="text"
                  placeholder="搜索同源引書..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="supple-info-search-input"
                />
                {searchTerm && (
                  <button
                    onClick={() => setSearchTerm("")}
                    className="supple-info-search-clear"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            {relatedBooks.length > 0 ? (
              <>
                <div className="supple-info-related-grid">
                  {currentBooks.map((book) => (
                    <div key={book.doc_id} className="supple-info-related-item">
                      <Link
                        to={`/supplementbook/${book.doc_id}`}
                        className="supple-info-related-link"
                      >
                        {book.doc_title}
                      </Link>
                    </div>
                  ))}
                </div>
                <div className="supple-info-pagination">
                  <button
                    onClick={() => paginate(currentPage - 1)}
                    disabled={currentPage === 1}
                    className="supple-info-page-btn"
                  >
                    &lt;
                  </button>

                  {getPageNumbers().map((number, index) =>
                    number === "..." ? (
                      <span
                        key={`ellipsis-${index}`}
                        className="supple-info-page-ellipsis"
                      >
                        ...
                      </span>
                    ) : (
                      <button
                        key={number}
                        onClick={() => paginate(number)}
                        className={`supple-info-page-btn ${
                          currentPage === number ? "active" : ""
                        }`}
                      >
                        {number}
                      </button>
                    )
                  )}

                  <button
                    onClick={() => paginate(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    className="supple-info-page-btn"
                  >
                    &gt;
                  </button>

                  <div className="supple-info-page-jump">
                    <span>跳轉到:</span>
                    <input
                      type="number"
                      min="1"
                      max={totalPages}
                      value={pageInput}
                      onChange={handlePageInputChange}
                      className="supple-info-page-input"
                    />
                    <button
                      onClick={handlePageJump}
                      disabled={!pageInput}
                      className="supple-info-page-jump-btn"
                    >
                      確定
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <p className="supple-info-no-data">
                {searchTerm ? "沒有找到匹配的同源引書" : "暫無同源引書"}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default BookInfo;

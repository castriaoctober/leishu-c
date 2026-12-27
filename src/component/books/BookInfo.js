import React, { useState, useEffect } from "react";
import axios from "axios";
import { useParams, Link } from "react-router-dom";
import TitleNode from "./TitleNode";
import "./BookInfo.css";

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;

const BookInfo = () => {
  const { doc_id } = useParams();
  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [titles, setTitles] = useState([]);
  const [selectedTitleId, setSelectedTitleId] = useState(null);

  useEffect(() => {
    axios
      .get(`${API_BASE_URL}/read/docs/${doc_id}/`)
      .then((response) => {
        setBook(response.data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.response?.data?.error || "加載失敗");
        setLoading(false);
      });
  }, [doc_id]);

  useEffect(() => {
    axios
      .get(`${API_BASE_URL}/read/docs/${doc_id}/titles/`)
      .then((res) => setTitles(res.data.tree))
      .catch(() => setTitles([]));
  }, [doc_id]);

  if (loading) return <div className="info-loading-state">加載中...</div>;
  if (error) return <div className="info-error-state">{error}</div>;
  if (!book) return null;

  const imagePath = book.doc_id
    ? `/images/books/${book.doc_id}`
    : "https://via.placeholder.com/200x300";

  return (
    <div className="book-info-container">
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
      <div className="info-book-title">
        {book.doc_title}
        <div className="info-action-links">
          <Link to={`/book/${book.doc_id}/read`} className="info-read-link">
            閱讀原文
          </Link>
        </div>
      </div>

      <div className="info-middle-section">
        <div className="info-left-section">
          <div className="info-meta-section-out">
            <h3 className="info-section-title">基本信息</h3>
            <div className="info-meta-section">
              <div className="info-meta-image-container">
                {/* 展示书籍图片，如果不存在则显示占位图 */}
                <img
                  src={`/images/books/${book.doc_id}.png`}
                  alt={book.doc_title}
                  onError={e => { e.target.onerror = null; e.target.src = 'https://via.placeholder.com/200x300'; }}
                  className="info-meta-image"
                  style={{ width: '200px', height: '300px', objectFit: 'cover', borderRadius: '8px', border: '1px solid #eee' }}
                />
              </div>
              <div className="info-meta-items-container">
                <p className="info-meta-item">
                  <span className="info-meta-label">朝代</span> {book.dynasty}
                </p>
                <p className="info-meta-item">
                  <span className="info-meta-label">分類</span>
                  {book.doc_specific_category}
                </p>
                <p className="info-meta-item">
                  <span className="info-meta-label">編纂體例</span>
                  {book.doc_style}
                </p>
                <p className="info-meta-item">
                  <span className="info-meta-label">編纂時間</span>
                  {book.compilation_time}
                </p>
                <p className="info-meta-item">
                  <span className="info-meta-label">印刷時間</span>
                  {book.printing_time}
                </p>
                <p className="info-meta-item">
                  <span className="info-meta-label">出版時間</span>
                  {book.publication_time}
                </p>
                <p className="info-meta-item">
                  <span className="info-meta-label">書籍類型</span>
                  {book.doc_type ? "類書" : "輯佚"}
                </p>
                <p className="info-meta-item">
                  <span className="info-meta-label">元數據來源</span>
                  {book.source}
                </p>
              </div>
            </div>
          </div>

          <div className="info-authors-section">
            <h3 className="info-section-title">編纂者</h3>
            {book.authors && book.authors.length > 0 ? (
              <ul className="info-authors-list">
                {book.authors.map((author) => (
                  <li key={author.author_id} className="info-author-item">
                    <Link
                      to={`/writer/${author.author_id}`}
                      className="info-author-link"
                    >
                      {author.author_name}
                    </Link>
                    {author.author_org && (
                      <span className="info-author-details">
                        ({author.author_org}) - {author.role}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p>暫無編纂者信息</p>
            )}
          </div>
        </div>

        <div className="info-right-section">
          <div className="info-title-tree-section">
            <h3 className="info-section-title">目錄</h3>
            <div className="info-title-tree-container">
              {titles.map((title) => (
                <TitleNode
                  key={title.title_id}
                  node={title}
                  setSelectedTitleId={setSelectedTitleId}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BookInfo;

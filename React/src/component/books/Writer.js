import React, { useState, useEffect } from "react";
import axios from "axios";
import { useParams, Link } from "react-router-dom";

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;

const Writer = () => {
  const { author_id } = useParams();
  const [author, setAuthor] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchAuthorData = async () => {
      try {
        const response = await axios.get(
          `${API_BASE_URL}/read/authors/${author_id}/`
        );
        setAuthor(response.data);
        setDocuments(response.data.documents || []);
        setLoading(false);
      } catch (err) {
        setError(err.response?.data?.error || "加載編纂者信息失敗");
        setLoading(false);
      }
    };

    fetchAuthorData();
  }, [author_id]);

  if (loading)
    return (
      <div
        style={{
          textAlign: "center",
          padding: "40px",
          color: "#666",
          fontSize: "18px",
        }}
      >
        加載中...
      </div>
    );

  if (error)
    return (
      <div
        style={{
          textAlign: "center",
          padding: "40px",
          color: "#e74c3c",
          fontSize: "18px",
        }}
      >
        {error}
      </div>
    );

  if (!author) return null;

  return (
    <div style={styles.container}>
      {/* 麵包屑導航位置 */}
      <div style={styles.breadcrumb}>
        <Link to="/BookResource" style={styles.breadcrumbLink}>
          資源瀏覽
        </Link>
        <span style={styles.breadcrumbSeparator}>/</span>
        <span style={styles.breadcrumbCurrent}>
          <Link
            to={`/writer/${author.author_id}`}
            style={styles.breadcrumbLink}
          >
            {author.author_name}
          </Link>
        </span>
      </div>

      {/* 作者名稱 - 靠左對齊 */}
      <h1 style={styles.title}>{author.author_name}</h1>

      {/* 作者信息頭部卡片 */}
      <div style={styles.card}>
        <div style={styles.sectionHeader}>
          <h2 style={styles.sectionTitle}>基礎信息</h2>
        </div>
        <div style={styles.twoColumnGrid}>
          <div style={styles.documentCard}>
            <strong style={styles.label}>機構</strong>
            {author.author_org || "未知"}
          </div>
          <div style={styles.documentCard}>
            <strong style={styles.label}>加入時間</strong>
            {new Date(author.create_time).toLocaleDateString()}
          </div>
        </div>
      </div>

      {/* 參與編纂的文獻卡片 */}
      <div style={styles.card}>
        <div style={styles.sectionHeader}>
          <h2 style={styles.sectionTitle}>參與編纂的文獻</h2>
        </div>
        {documents.length > 0 ? (
          <div style={styles.documentCardsContainer}>
            {documents.map((doc) => (
              <div key={doc.doc_id} style={styles.documentCard}>
                <Link to={`/book/${doc.doc_id}`} style={styles.documentLink}>
                  {doc.doc_title}
                </Link>
                <div style={styles.documentMeta}>({doc.role})</div>
              </div>
            ))}
          </div>
        ) : (
          <p style={styles.noData}>暫無編纂文獻記錄</p>
        )}
      </div>

      {/* 相關人物卡片 */}
      <div style={styles.card}>
        <div style={styles.sectionHeader}>
          <h2 style={styles.sectionTitle}>相關人物</h2>
        </div>
        <p style={styles.noData}>暫無相關人物信息</p>
      </div>
    </div>
  );
};

const styles = {
  container: {
    width: "75%",
    padding: "20px",
    display: "flex",
    flexDirection: "column",
    gap: "20px",
    margin: "0 auto",
  },
  // 麵包屑導航樣式
  breadcrumb: {
    marginBottom: "20px",
    fontSize: "14px",
    color: "#666",
    textAlign: "left",
  },
  breadcrumbLink: {
    color: "#1f2329",
    textDecoration: "none",
    ":hover": {
      textDecoration: "underline",
    },
  },
  breadcrumbSeparator: {
    margin: "0 8px",
    color: "#999",
  },
  breadcrumbCurrent: {
    color: "#333",
    fontWeight: "500",
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: "8px",
    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.1)",
    padding: "24px",
  },
  title: {
    fontSize: "28px",
    margin: "0 0 20px 0",
    color: "#333",
    textAlign: "left",
  },
  sectionHeader: {
    borderLeft: "4px solid #b96a52",
    paddingLeft: "16px",
    marginBottom: "20px",
  },
  sectionTitle: {
    fontSize: "22px",
    margin: "0",
    color: "#444",
    textAlign: "left",
  },
  // 基本信息兩列布局
  twoColumnGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, 1fr)",
    gap: "16px",
  },
  // 文獻卡片容器 - 3列布局
  documentCardsContainer: {
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: "20px",
  },
  // 文獻卡片樣式
  documentCard: {
    backgroundColor: "#f8f9fa",
    padding: "16px",
    borderRadius: "6px",
    border: "1px solid #eaeaea", // 不明顯的外邊線
    boxShadow: "0 1px 3px rgba(0, 0, 0, 0.05)",
    transition: "all 0.2s ease",
    ":hover": {
      transform: "translateY(-2px)",
      boxShadow: "0 4px 12px rgba(0, 0, 0, 0.1)",
      borderColor: "#ddd",
    },
  },
  documentLink: {
    color: "#2d2e2e",
    textDecoration: "none",
    fontSize: "16px",
    fontWeight: "500",
    marginBottom: "8px",
    display: "block",
    ":hover": {
      color: "#2d2e2e",
      textDecoration: "underline",
    },
  },
  documentMeta: {
    color: "#666",
    fontSize: "14px",
  },
  // 其他樣式
  label: {
    color: "#666",
    marginRight: "8px",
  },
  noData: {
    color: "#888",
    margin: "0",
    textAlign: "left",
  },
};

export default Writer;

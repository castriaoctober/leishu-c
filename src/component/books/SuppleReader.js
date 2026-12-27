import React, { useState, useEffect } from "react";
import axios from "axios";
import { useParams, Link, useNavigate } from "react-router-dom";
import "./SuppleReader.css";
import UserButton from "../../component/user/UserButton";

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;

const SupplementReader = () => {
  const navigate = useNavigate();
  const { doc_id } = useParams();
  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reconstructions, setReconstructions] = useState([]);
  const [originalTitle, setOriginalTitle] = useState("");
  const [activeRecon, setActiveRecon] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageGroups, setPageGroups] = useState([]);
  const [currentPageContents, setCurrentPageContents] = useState([]);

  // 收藏按鈕組件，仿照 BookReader.js
  const CollectionButton = ({ doc_id }) => {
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

  // 歷史記錄功能，仿照 BookReader.js
  useEffect(() => {
    const recordViewHistory = async () => {
      if (!reconstructions.length || !originalTitle) {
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
      try {
        const response = await fetch(`${API_BASE_URL}/user/history/`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(requestData),
        });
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
  }, [doc_id, reconstructions.length, originalTitle]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const reconResponse = await axios.get(
          `${API_BASE_URL}/read/reconstructions/${doc_id}/`
        );

        if (reconResponse.data.status === "success") {
          setReconstructions(reconResponse.data.reconstructions);
          setOriginalTitle(reconResponse.data.original_title);
          if (reconResponse.data.reconstructions.length > 0) {
            setActiveRecon(reconResponse.data.reconstructions[0].full_text_id);
          }
        } else {
          setError(reconResponse.data.message);
        }
        setLoading(false);
      } catch (err) {
        setError(err.response?.data?.error || "加載失敗");
        setLoading(false);
      }
    };

    fetchData();
  }, [doc_id]);

  useEffect(() => {
    if (!activeRecon || reconstructions.length === 0) return;

    const currentRecon = reconstructions.find(
      (r) => r.full_text_id === activeRecon
    );
    if (!currentRecon) return;

    const pageMap = new Map();

    currentRecon.contents.forEach((content) => {
      const pageKey = `${content.page_number}_${content.page_type}`;

      if (!pageMap.has(pageKey)) {
        pageMap.set(pageKey, {
          pageNumber: content.page_number,
          pageType: content.page_type,
          contents: [],
        });
      }

      pageMap.get(pageKey).contents.push(content);
    });

    const sortedPages = Array.from(pageMap.values()).sort((a, b) => {
      if (a.pageNumber !== b.pageNumber) {
        return a.pageNumber - b.pageNumber;
      }
      return a.pageType.localeCompare(b.pageType);
    });

    setPageGroups(sortedPages);
    setCurrentPage(1);
  }, [activeRecon, reconstructions]);

  useEffect(() => {
    if (pageGroups.length > 0 && currentPage <= pageGroups.length) {
      const currentPageData = pageGroups[currentPage - 1];
      const sortedContents = [...currentPageData.contents].sort(
        (a, b) => a.full_text_order - b.full_text_order
      );
      setCurrentPageContents(sortedContents);
    } else {
      setCurrentPageContents([]);
    }
  }, [currentPage, pageGroups]);

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= pageGroups.length) {
      setCurrentPage(newPage);
    }
  };

  // 格式化标题链显示
  const formatTitleChain = (titleChain) => {
    if (!titleChain || titleChain.length === 0) return "未知来源";
    
    return titleChain.map(title => title.title_name).join(" > ");
  };

  // 获取当前激活的重构项
  const getActiveReconstruction = () => {
    return reconstructions.find(r => r.full_text_id === activeRecon);
  };

  if (loading) return <div className="supple-read-loading">加載中...</div>;
  if (error) return <div className="supple-read-error">{error}</div>;
  if (!book && reconstructions.length > 0) {
    const firstRecon = reconstructions[0];
    setBook({
      doc_title: formatTitleChain(firstRecon.title_chain) || firstRecon.source_doc_title,
    });
    return <div className="supple-read-loading">加載書籍信息...</div>;
  }
  if (!book) return null;

  const getPageDisplayName = (page) => {
    return `第 ${page.pageNumber} 頁 ( ${
      page.pageType === "A" ? "右" : "左"
    } )`;
  };

  return (
    <div className="read-frame">
      {/* 頂部導航欄 */}
      <div className="read-top">
        <div className="left-group">
          <Link to={`/supplementbook/${doc_id}`} className="read-top-return">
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
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{ fontWeight: 600 }}>{originalTitle}</span>
            <CollectionButton doc_id={doc_id} />
          </div>
        </div>

        <div className="read-top-user">
          <UserButton />
        </div>
      </div>

      {/* 實質內容框 */}
      <div className="supple-read-container">
        {/* 側邊欄 */}
        <div className="supple-read-sidebar">
          <h3>輯佚來源</h3>
          <ul className="supple-read-list">
            {reconstructions.map((recon) => (
              <li
                key={recon.full_text_id}
                className={`supple-read-item ${
                  activeRecon === recon.full_text_id ? "supple-read-active" : ""
                }`}
                onClick={() => {
                  setActiveRecon(recon.full_text_id);
                }}
              >
                {formatTitleChain(recon.title_chain)}
              </li>
            ))}
          </ul>
        </div>

        {/* 閱讀欄 */}
        <div className="supple-read-content-section">
          {/* 閱讀區麵包屑導航 */}
          <div className="read-crumb">
            <div className="breadcrumb">
              <Link to="/BookResource" className="breadcrumb-link">
                資源瀏覽
              </Link>
              <span className="breadcrumb-separator">/</span>
              <Link
                to={`/supplementbook/${doc_id}`}
                className="breadcrumb-link"
              >
                {originalTitle}
              </Link>
              <span className="breadcrumb-separator">/</span>
              <span className="breadcrumb-current">第 {currentPage} 頁</span>
            </div>
          </div>

          {/* 中間具體內容 */}
          <div className="mid-main-book">
            <h2 className="supple-read-section-title" style={{marginTop:"10px"}}>{originalTitle}</h2>

            <div className="supple-read-content-box">
              {pageGroups.length > 0 ? (
                <>
                  <div className="supple-read-content-header">
                    <span
                      style={{
                        borderRight: "2px solid",
                        paddingRight: "8px",
                        marginRight: "8px",
                        borderColor: "#efeff0",
                      }}
                    >
                      {activeRecon &&
                        `出自${
                          formatTitleChain(getActiveReconstruction()?.title_chain)
                        }`}
                      {getPageDisplayName(pageGroups[currentPage - 1])}
                    </span>
                  </div>

                  {/* 正文內容 */}
                  <div className="supple-read-content-text">
                    {currentPageContents.map((content, index) => (
                      <p
                        key={`${content.text_type}_${index}`}
                        className={`supple-read-text-item text-type-${content.text_type}`}
                        style={{ textIndent: "2em" }}
                      >
                        {content.text}
                      </p>
                    ))}
                  </div>
                </>
              ) : (
                <p className="supple-read-no-content">未找到相關輯佚內容</p>
              )}
            </div>
          </div>

          <div className="foot-pages">
            {pageGroups.length > 1 && (
              <div className="supple-read-pagination">
                <button
                  className="supple-read-page-btn"
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage === 1}
                >
                  &lt; 上一頁
                </button>

                {pageGroups.map((_, index) => (
                  <button
                    key={index}
                    className={`supple-read-page-btn ${
                      currentPage === index + 1 ? "supple-read-active" : ""
                    }`}
                    onClick={() => handlePageChange(index + 1)}
                  >
                    {index + 1}
                  </button>
                ))}

                <button
                  className="supple-read-page-btn"
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage === pageGroups.length}
                >
                  下一頁 &gt;
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SupplementReader;
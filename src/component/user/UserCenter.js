import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { Spin, Alert, Tabs, List, Tag, Skeleton, Empty } from "antd";
import "./UserCenter.css";

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;

export default function UserCenter() {
  const navigate = useNavigate();
  const [userData, setUserData] = useState({
    collections: [],
    bookmarks: [],
    history: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const userInfo = JSON.parse(localStorage.getItem("userInfo"));

  // 從 localStorage 讀取當前內容，如果沒有則默認為 "my-collection"
  const [currentContent, setCurrentContent] = useState(
    localStorage.getItem("currentContent") || "my-collection"
  );

  const handleLogout = () => {
    localStorage.removeItem("isLoggedIn");
    localStorage.removeItem("userInfo");
    localStorage.removeItem("currentContent"); // 清除存儲的內容
    navigate("/");
  };

  // 獲取用戶收藏等數據
  useEffect(() => {
    const fetchData = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/user/user_dashboard/`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            user_info: userInfo,
          }),
        });

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const res = await response.json();
        setUserData({
          collections: res.collections || [],
          bookmarks: res.bookmarks || [],
          history: res.history || [],
        });
      } catch (err) {
        if (err.response?.status === 400) {
          navigate("/sign_in");
        } else {
          setError(err.message);
          console.error(err);
        }
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const handleSelectContent = (content) => {
    setCurrentContent(content);
    localStorage.setItem("currentContent", content); // 存儲當前選中的內容
  };

  if (loading) {
    return <Spin tip="Loading..." />;
  }

  if (error) {
    return <Alert message="Error" description={error} type="error" showIcon />;
  }

  return (
    <div className="user-center-container">
      {/* 上部選框 */}

      <div className="user-center-left">
        {/* 退出按鈕 */}
        <button className="logout-button" onClick={handleLogout}>
          <div className="text">退出登錄</div>
        </button>
        <ChooseContentSection
          userInfo={userInfo}
          onSelectContent={handleSelectContent}
          currentContent={currentContent}
        />
      </div>

      {/* 下方內容展示 */}
      <div className="user-center-right">
        <ContentDisplaySection
          userData={userData}
          currentContent={currentContent}
        />
      </div>
    </div>
  );
}

function ChooseContentSection({ userInfo, onSelectContent, currentContent }) {
  const handleContentChange = (content) => {
    onSelectContent(content);
  };

  return (
    <div className="choose-content-center">
      <Tabs defaultActiveKey="1">
        <Tabs.TabPane tab="" key="1">
          <div
            className="user-info"
            style={{
              textAlign: "left",
              fontFamily: '"PingFang SC"',
              fontSize: "22px",
              fontStyle: "normal",
              fontWeight: 500,
              lineHeight: "28px",
            }}
          >
            {userInfo.userName}
          </div>
        </Tabs.TabPane>
      </Tabs>

      {/* 選框們 */}
      <div style={{ marginTop: "0px" }}>
        <button
          className={`content-button ${
            currentContent === "my-collection" ? "active" : ""
          }`}
          onClick={() => handleContentChange("my-collection")}
        >
          我的收藏
        </button>
        <button
          className={`content-button ${
            currentContent === "my-bookmark" ? "active" : ""
          }`}
          onClick={() => handleContentChange("my-bookmark")}
        >
          我的書籤
        </button>
        <button
          className={`content-button ${
            currentContent === "history-record" ? "active" : ""
          }`}
          onClick={() => handleContentChange("history-record")}
        >
          歷史記錄
        </button>
      </div>
    </div>
  );
}

function ContentDisplaySection({ userData, currentContent }) {
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;
  const navigate = useNavigate();

  // 展開/收起狀態
  const [expandState, setExpandState] = useState({
    leishu: true,
    jiyi: true,
    // 書籤和歷史記錄分組的key會動態添加
  });

  const toggleExpand = (key) => {
    setExpandState((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // 刪除功能
  const handleDeleteItem = async (item) => {
    try {
      let endpoint = "";
      let body = {};

      if (currentContent === "my-collection") {
        endpoint = `${API_BASE_URL}/user/collections/`;
        body = {
          user_id: JSON.parse(localStorage.getItem("userInfo")).userId,
          doc_id: item.doc_id,
          action: "delete",
        };
      } else if (currentContent === "my-bookmark") {
        endpoint = `${API_BASE_URL}/user/bookmarks/`;
        body = {
          user_id: JSON.parse(localStorage.getItem("userInfo")).userId,
          mark_id: item.id,
          page_id: item.page_id,
          doc_id: item.doc_id,
          action: "delete",
        };
      }

      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      // 刷新數據
      window.location.reload();
    } catch (err) {
      console.error("刪除失敗:", err);
      alert("刪除失敗，請重試");
    }
  };

  // 根據當前內容選擇數據
  const getCurrentData = () => {
    switch (currentContent) {
      case "my-collection":
        // 按 doc_type 分類
        const leishu = userData.collections.filter(
          (item) => item.doc_type === true || item.doc_type === 1
        );
        const jiyi = userData.collections.filter(
          (item) => item.doc_type === false || item.doc_type === 0
        );
        return { leishu, jiyi };
      case "my-bookmark": {
        // 按 doc_id 分組
        const grouped = {};
        userData.bookmarks.forEach((item) => {
          if (!grouped[item.doc_id]) {
            grouped[item.doc_id] = {
              doc_title: item.doc_title,
              doc_id: item.doc_id,
              bookmarks: [],
            };
          }
          grouped[item.doc_id].bookmarks.push({
            id: item.mark_id,
            title: item.doc_title || `書籤 ${item.mark_id}`,
            selection: `原文:${item.selection_data || "無選中內容"}`,
            note: `書籤:${item.note || "無備註"}`,
            docId: item.doc_id,
            page_id: item.page_id,
            create_time: item.create_time,
          });
        });
        // 返回數組，方便遍歷
        return Object.values(grouped);
      }
      case "history-record": {
        // 按日期分組
        const grouped = {};
        userData.history.forEach((item) => {
          const date = new Date(item.browse_time).toLocaleDateString();
          if (!grouped[date]) grouped[date] = [];
          grouped[date].push({
            id: item.history_id,
            title: item.doc_title || `歷史記錄 ${item.history_id}`,
            content: `瀏覽時間: ${new Date(item.browse_time).toLocaleString()}`,
            docId: item.doc_id,
            browse_time: item.browse_time,
          });
        });
        // 返回按日期排序的數組 [{date, records: [...]}, ...]
        return Object.entries(grouped)
          .sort((a, b) => new Date(b[0]) - new Date(a[0]))
          .map(([date, records]) => ({ date, records }));
      }
      default:
        return [];
    }
  };
  const currentData = getCurrentData();

  const handlePageChange = (page) => {
    setCurrentPage(page);
  };

  // 修改 handleItemClick 以支持不同 doc_type 跳轉
  function handleItemClick(docId, page_id, isLeishu) {
    if (currentContent === "my-collection") {
      if (isLeishu) {
        navigate(`/book/${docId}/read`);
      } else {
        navigate(`/supplementbook/${docId}/read`);
      }
    } else {
      // 書籤和歷史記錄原有跳轉邏輯
      navigate(`/book/${docId}/read`, { state: { page_id: page_id } });
    }
  }

  return (
    <div className="content-display">
      {currentContent === "my-collection" ? (
        currentData.leishu.length === 0 && currentData.jiyi.length === 0 ? (
          <Empty description="暫無數據" />
        ) : (
          <>
            {currentData.leishu.length > 0 && (
              <>
                <h4
                  style={{
                    color: "black",
                    cursor: "pointer",
                    userSelect: "none",
                    textAlign: "left",
                    margin: "0px 0px 2px 5px",
                  }}
                  onClick={() => toggleExpand("leishu")}
                >
                  類書
                  {expandState.leishu ? (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="12"
                      height="12"
                      viewBox="0 0 12 12"
                      fill="none"
                    >
                      <path
                        d="M10.2799 4.82809L6.37733 9.3161C6.17801 9.54532 5.82204 9.54532 5.62272 9.3161L1.7201 4.82809C1.4387 4.50448 1.66855 4 2.09741 4H9.90265C10.3315 4 10.5614 4.50448 10.2799 4.82809Z"
                        fill="#1C1F23"
                        fill-opacity="0.6"
                      />
                    </svg>
                  ) : (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="12"
                      height="12"
                      viewBox="0 0 12 12"
                      fill="none"
                    >
                      <path
                        d="M4.82809 1.7203L9.3161 5.62292C9.54532 5.82223 9.54532 6.1782 9.3161 6.37752L4.82809 10.2801C4.50448 10.5615 4 10.3317 4 9.90284L4 2.0976C4 1.66875 4.50448 1.43889 4.82809 1.7203Z"
                        fill="#1C1F23"
                        fill-opacity="0.6"
                      />
                    </svg>
                  )}
                </h4>
                {expandState.leishu && (
                  <div className="card-list">
                    {currentData.leishu.map((item) => (
                      <div
                        key={item.collect_id}
                        className="card-box"
                        onMouseEnter={(e) =>
                          e.currentTarget.classList.add("hover")
                        }
                        onMouseLeave={(e) =>
                          e.currentTarget.classList.remove("hover")
                        }
                        style={{
                          cursor: "pointer",
                          backgroundColor: "#F8F9FA",
                        }}
                      >
                        <div className="card-header">
                          <h4
                            onClick={() =>
                              handleItemClick(item.doc_id, undefined, true)
                            }
                          >
                            {item.doc_title || `收藏 ${item.collect_id}`}
                          </h4>
                          <button
                            className="delete-button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteItem({
                                id: item.collect_id,
                                docId: item.doc_id,
                              });
                            }}
                            aria-label="刪除收藏"
                          >
                            刪除
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
            {currentData.jiyi.length > 0 && (
              <>
                <h4
                  style={{
                    color: "black",
                    cursor: "pointer",
                    userSelect: "none",
                    textAlign: "left",
                    margin: "0px 0px 2px 5px",
                  }}
                  onClick={() => toggleExpand("jiyi")}
                >
                  輯佚
                  {expandState.jiyi ? (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="12"
                      height="12"
                      viewBox="0 0 12 12"
                      fill="none"
                    >
                      <path
                        d="M10.2799 4.82809L6.37733 9.3161C6.17801 9.54532 5.82204 9.54532 5.62272 9.3161L1.7201 4.82809C1.4387 4.50448 1.66855 4 2.09741 4H9.90265C10.3315 4 10.5614 4.50448 10.2799 4.82809Z"
                        fill="#1C1F23"
                        fill-opacity="0.6"
                      />
                    </svg>
                  ) : (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="12"
                      height="12"
                      viewBox="0 0 12 12"
                      fill="none"
                    >
                      <path
                        d="M4.82809 1.7203L9.3161 5.62292C9.54532 5.82223 9.54532 6.1782 9.3161 6.37752L4.82809 10.2801C4.50448 10.5615 4 10.3317 4 9.90284L4 2.0976C4 1.66875 4.50448 1.43889 4.82809 1.7203Z"
                        fill="#1C1F23"
                        fill-opacity="0.6"
                      />
                    </svg>
                  )}
                </h4>
                {expandState.jiyi && (
                  <div className="card-list">
                    {currentData.jiyi.map((item) => (
                      <div
                        key={item.collect_id}
                        className="card-box"
                        onMouseEnter={(e) =>
                          e.currentTarget.classList.add("hover")
                        }
                        onMouseLeave={(e) =>
                          e.currentTarget.classList.remove("hover")
                        }
                        style={{
                          cursor: "pointer",
                          backgroundColor: "#F8F9FA",
                        }}
                      >
                        <div className="card-header">
                          <h4
                            onClick={() =>
                              handleItemClick(item.doc_id, undefined, false)
                            }
                          >
                            {item.doc_title || `收藏 ${item.collect_id}`}
                          </h4>
                          <button
                            className="delete-button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteItem({
                                id: item.collect_id,
                                docId: item.doc_id,
                              });
                            }}
                            aria-label="刪除收藏"
                          >
                            刪除
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </>
        )
      ) : currentContent === "my-bookmark" ? (
        currentData.length === 0 ? (
          <Empty description="暫無數據" />
        ) : (
          <>
            {currentData.map((group) => {
              const groupKey = `bookmark_${group.doc_id}`;
              const expanded = expandState[groupKey] !== false;
              return (
                <div key={group.doc_id} style={{ marginBottom: 32 }}>
                  <h4
                    style={{
                      color: "black",
                      cursor: "pointer",
                      userSelect: "none",
                      textAlign: "left",
                      margin: "0px 0px 2px 5px",
                    }}
                    onClick={() => toggleExpand(groupKey)}
                  >
                    {group.doc_title || `文獻 ${group.doc_id}`}
                    {expanded ? (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="12"
                        height="12"
                        viewBox="0 0 12 12"
                        fill="none"
                      >
                        <path
                          d="M10.2799 4.82809L6.37733 9.3161C6.17801 9.54532 5.82204 9.54532 5.62272 9.3161L1.7201 4.82809C1.4387 4.50448 1.66855 4 2.09741 4H9.90265C10.3315 4 10.5614 4.50448 10.2799 4.82809Z"
                          fill="#1C1F23"
                          fill-opacity="0.6"
                        />
                      </svg>
                    ) : (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="12"
                        height="12"
                        viewBox="0 0 12 12"
                        fill="none"
                      >
                        <path
                          d="M4.82809 1.7203L9.3161 5.62292C9.54532 5.82223 9.54532 6.1782 9.3161 6.37752L4.82809 10.2801C4.50448 10.5615 4 10.3317 4 9.90284L4 2.0976C4 1.66875 4.50448 1.43889 4.82809 1.7203Z"
                          fill="#1C1F23"
                          fill-opacity="0.6"
                        />
                      </svg>
                    )}
                  </h4>
                  {expanded && (
                    <div className="card-list bookmark-list">
                      {group.bookmarks.map((item) => (
                        <div
                          key={item.id}
                          className="card-box"
                          onMouseEnter={(e) =>
                            e.currentTarget.classList.add("hover")
                          }
                          onMouseLeave={(e) =>
                            e.currentTarget.classList.remove("hover")
                          }
                          style={{
                            cursor: "pointer",
                            backgroundColor: "#F8F9FA",
                          }}
                        >
                          <div className="card-header">
                            <h4
                              onClick={() =>
                                handleItemClick(item.docId, item.page_id)
                              }
                            ></h4>
                            <button
                              className="delete-button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteItem(item);
                              }}
                              aria-label="刪除書籤"
                            >
                              刪除
                            </button>
                          </div>
                          <p
                            className="selection-data"
                            style={{ color: "#646A73" }}
                          >
                            {item.selection}
                          </p>
                          <p className="note">{item.note}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )
      ) : currentContent === "history-record" ? (
        currentData.length === 0 ? (
          <Empty description="暫無數據" />
        ) : (
          <>
            {currentData.map((group) => {
              const groupKey = `history_${group.date}`;
              const expanded = expandState[groupKey] !== false; // 默認展開
              return (
                <div key={group.date} style={{ marginBottom: 32 }}>
                  <h4
                    style={{
                      color: "black",
                      cursor: "pointer",
                      userSelect: "none",
                      textAlign: "left",
                      margin: "0px 0px 2px 5px",
                    }}
                    onClick={() => toggleExpand(groupKey)}
                  >
                    {group.date}
                    {expanded ? (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="12"
                        height="12"
                        viewBox="0 0 12 12"
                        fill="none"
                      >
                        <path
                          d="M10.2799 4.82809L6.37733 9.3161C6.17801 9.54532 5.82204 9.54532 5.62272 9.3161L1.7201 4.82809C1.4387 4.50448 1.66855 4 2.09741 4H9.90265C10.3315 4 10.5614 4.50448 10.2799 4.82809Z"
                          fill="#1C1F23"
                          fill-opacity="0.6"
                        />
                      </svg>
                    ) : (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="12"
                        height="12"
                        viewBox="0 0 12 12"
                        fill="none"
                      >
                        <path
                          d="M4.82809 1.7203L9.3161 5.62292C9.54532 5.82223 9.54532 6.1782 9.3161 6.37752L4.82809 10.2801C4.50448 10.5615 4 10.3317 4 9.90284L4 2.0976C4 1.66875 4.50448 1.43889 4.82809 1.7203Z"
                          fill="#1C1F23"
                          fill-opacity="0.6"
                        />
                      </svg>
                    )}
                  </h4>
                  {expanded && (
                    <div className="card-list">
                      {group.records.map((item) => (
                        <div
                          key={item.id}
                          className="card-box"
                          onMouseEnter={(e) =>
                            e.currentTarget.classList.add("hover")
                          }
                          onMouseLeave={(e) =>
                            e.currentTarget.classList.remove("hover")
                          }
                          style={{
                            cursor: "pointer",
                            backgroundColor: "#F8F9FA",
                          }}
                        >
                          <div className="card-header">
                            <h4 onClick={() => handleItemClick(item.docId)}>
                              {item.title}
                            </h4>
                          </div>
                          <p className="content-info">{item.content}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )
      ) : null}
    </div>
  );
}

import "./App.css";
import React, { useState, useEffect } from "react";
import "./MainPage.css";
import { QuestionCircleOutlined, SearchOutlined } from "@ant-design/icons";
import { Tooltip } from "antd";

import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";

// 導入與用戶登錄相關的組件
import UserButton from "./component/user/UserButton";
import UserLogin from "./component/user/UserLogin";
import UserRegister from "./component/user/UserRegister";
import UserCenter from "./component/user/UserCenter";

// 導入閱讀正文、資源瀏覽、用戶手冊
import UserGuide from "./component/UserGuide";
import AboutUs from "./component/AboutUs";
import FindPassword from "./component/user/FindPassword";
import DataAnnotation from "./component/resource/DataAnnotation";

import SearchPage from "./component/search/SearchPage";
import EsSearch from "./component/essearch/EsSearch";
import SearchForm from "./component/essearch/SearchForm";
import BookResource from "./component/books/BookResource";
import BookInfo from "./component/books/BookInfo";
import CompareView from "./component/essearch/CompareView";
import BookReader from "./component/books/BookReader";
import Writer from "./component/books/Writer";
import SupplementBookInfo from "./component/books/SupplementBookInfo";
import SupplementReader from "./component/books/SuppleReader";

import logo from "./assets/logo.png";

function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <Header />
        <Routes>
          <Route path="/" element={<MainPage />} />
          <Route path="/SearchPage" element={<SearchPage />} />
          <Route path="/UserLogin" element={<UserLogin />} />
          <Route path="/UserCenter" element={<UserCenter />} />
          <Route path="/FindPassword" element={<FindPassword />} />
          <Route path="/UserGuide" element={<UserGuide />} />
          <Route path="/AboutUs" element={<AboutUs />} />
          <Route path="/UserRegister" element={<UserRegister />} />
          <Route path="/EsSearch" element={<EsSearch />} />
          <Route path="/BookResource" element={<BookResource />} />
          <Route path="/book/:doc_id" element={<BookInfo />} />
          <Route path="/book/:doc_id/read" element={<BookReader />} />
          <Route
            path="/supplementbook/:doc_id"
            element={<SupplementBookInfo />}
          />
          <Route
            path="/supplementbook/:doc_id/read"
            element={<SupplementReader />}
          />
          <Route path="/DataAnnotation" element={<DataAnnotation />} />
          <Route path="/compare" element={<CompareView />} />
          <Route path="/writer/:author_id" element={<Writer />} />
        </Routes>
      </BrowserRouter>
    </div>
  );
}

function Header() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchText, setSearchText] = useState("");

  const handleSearch = async (e) => {
    if (!searchText.trim()) return;

    try {
      navigate("/EsSearch", {
        state: {
          searchQuery: searchText,
          searchType: "basic",
          searchField: "all_fields",
        },
      });
    } catch (error) {
      console.error("搜索出錯:", error);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      handleSearch();
    }
  };

  // 檢查是否是閱讀器或對比閱讀頁面
  const isSupplementReader = location.pathname.endsWith("/read");
  const isComparePage = location.pathname === "/compare";
  if (isSupplementReader || isComparePage) {
    return <></>;
  }

  return (
    <div className="header-content">
      {/* 左：LOGO */}
      <div className="logo-container">
        <img
          src={logo}
          alt="中國古代類書知識服務平臺 LOGO"
          className="logo-img"
        />
        中國古代類書知識服務平臺
      </div>

      {/* 中：跳轉頁面 */}
      <div className="main-link-container">
        <Link to="/">首頁</Link>
        <Link to="/BookResource">資源瀏覽</Link>
        {/* <Link to="/AboutUs">關於我們</Link> */}
      </div>

      {/* 右：幫助與用戶 */}
      <div className="help-and-user">
        <Link to="/UserGuide">
          <div style={{ margin: "0px 10px" }}>
            <Tooltip title="幫助信息">
              <QuestionCircleOutlined />
            </Tooltip>
          </div>
        </Link>
        <UserButton />
      </div>
    </div>
  );
}

function MainPage() {
  // 示例書籍數據
  const books = [
    {
      img: require("./assets/doc/1.png"),
      title: "永樂大典",
      desc: "明代類書",
      link: "/book/1",
    },
    {
      img: require("./assets/doc/2.png"),
      title: "太平御覽",
      desc: "宋代類書",
      link: "/book/565",
    },
    {
      img: require("./assets/doc/3.png"),
      title: "初學記",
      desc: "唐代類書",
      link: "/book/569",
    },
    {
      img: require("./assets/doc/4.png"),
      title: "藝文類聚",
      desc: "唐代類書",
      link: "/book/570",
    },
    {
      img: require("./assets/doc/1.png"),
      title: "敬齋古今黈",
      desc: "永樂大典輯佚",
      link: "/supplementbook/2",
    },
    {
      img: require("./assets/doc/1.png"),
      title: "甕牖閑評",
      desc: "永樂大典輯佚",
      link: "/supplementbook/3",
    },
    {
      img: require("./assets/doc/1.png"),
      title: "芥隱筆記",
      desc: "永樂大典輯佚",
      link: "/supplementbook/4",
    },
  ];
  const [startIdx, setStartIdx] = useState(0);
  const visibleCount = 5;
  const total = books.length;

  const handlePrev = () => {
    setStartIdx((prev) => (prev - 1 + total) % total);
  };
  const handleNext = () => {
    setStartIdx((prev) => (prev + 1) % total);
  };

  // 計算當前顯示的5本書
  const visibleBooks = [];
  for (let i = 0; i < visibleCount; i++) {
    visibleBooks.push(books[(startIdx + i) % total]);
  }

  return (
    <>
      <div className="main-content">
        {/* 大搜索框部分 */}
        <div className="card">
          <p>中國古代類書知識服務平臺</p>
          <p
            style={{
              fontSize: "20px",
              margin: "10px 0px 0px 0px",
              color: "#707070",
            }}
          >
            知識集萃處 類書藏古今
          </p>
          <div className="search-container">
            <MainPageSearchForm />
          </div>
        </div>

        {/* 輪播圖部分 */}
        <div className="book-display">
          <button className="carousel-btn left" onClick={handlePrev}>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
            >
              <path
                d="M10.8619 1.52855C11.1223 1.7889 11.1223 2.21101 10.8619 2.47136L5.33333 7.99996L10.8619 13.5286C11.1223 13.7889 11.1223 14.211 10.8619 14.4714C10.6016 14.7317 10.1795 14.7317 9.91912 14.4714L4.39052 8.94277C3.86982 8.42207 3.86982 7.57785 4.39052 7.05715L9.91912 1.52856C10.1795 1.26821 10.6016 1.26821 10.8619 1.52855Z"
                fill="#646A73"
              />
            </svg>
          </button>
          <div className="carousel-track">
            {visibleBooks.map((book, idx) => (
              <Link to={book.link} className="carousel-item" key={idx}>
                <img src={book.img} alt={book.title} className="carousel-img" />
                <div className="carousel-title">{book.title}</div>
                <div className="carousel-desc">{book.desc}</div>
              </Link>
            ))}
          </div>
          <button className="carousel-btn right" onClick={handleNext}>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
            >
              <path
                d="M5.13813 14.4714C4.87778 14.2111 4.87778 13.789 5.13813 13.5286L10.6667 8.00004L5.13813 2.47145C4.87778 2.2111 4.87778 1.78899 5.13813 1.52864C5.39848 1.26829 5.82059 1.26829 6.08094 1.52864L11.6095 7.05723C12.1302 7.57793 12.1302 8.42215 11.6095 8.94285L6.08094 14.4714C5.82059 14.7318 5.39848 14.7318 5.13813 14.4714Z"
                fill="#646A73"
              />
            </svg>
          </button>
        </div>
      </div>
    </>
  );
}

function MainPageSearchForm() {
  const [activeTab, setActiveTab] = useState("regular");
  const [searchField, setSearchField] = useState("all_fields");
  const [searchText, setSearchText] = useState("");
  const [variantQuery, setVariantQuery] = useState("");
  const [milvusQuery, setMilvusQuery] = useState("");
  const [advancedQueries, setAdvancedQueries] = useState([
    { field: "literature", value: "", operator: "AND" },
  ]);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();

    let query = "";
    let searchType = "basic";
    let navigationState = {};

    switch (activeTab) {
      case "regular":
        if (!searchText.trim()) return;
        query = searchText;
        searchType = "basic";
        navigationState = {
          searchQuery: query,
          searchType: searchType,
          searchField: searchField,
          activeTab: activeTab,
        };
        break;
      case "variant":
        if (!variantQuery.trim()) return;
        query = variantQuery;
        searchType = "variant";
        navigationState = {
          searchQuery: query,
          searchType: searchType,
          activeTab: activeTab,
        };
        break;
      case "milvus":
        if (!milvusQuery.trim()) return;
        query = milvusQuery;
        searchType = "milvus";
        navigationState = {
          searchQuery: query,
          searchType: searchType,
          activeTab: activeTab,
        };
        break;
      case "advanced":
        // 檢查是否至少有一個條件有值
        const hasValidQuery = advancedQueries.some((q) => q.value.trim());
        if (!hasValidQuery) return;

        searchType = "advanced";
        navigationState = {
          searchType: searchType,
          activeTab: activeTab,
          advancedQueries: advancedQueries,
        };
        break;
    }

    try {
      navigate("/EsSearch", {
        state: navigationState,
      });
    } catch (error) {
      console.error("搜索出錯:", error);
    }
  };

  const handleAddQuery = () => {
    setAdvancedQueries([
      ...advancedQueries,
      { field: "literature", value: "", operator: "AND" },
    ]);
  };

  const handleRemoveQuery = (index) => {
    const newQueries = advancedQueries.filter((_, i) => i !== index);
    setAdvancedQueries(newQueries);
  };

  const handleQueryChange = (index, field, value) => {
    const newQueries = [...advancedQueries];
    newQueries[index] = { ...newQueries[index], [field]: value };
    setAdvancedQueries(newQueries);
  };

  const handleResetConditions = () => {
    setAdvancedQueries([{ field: "literature", value: "", operator: "AND" }]);
  };

  return (
    <div className="homepage-search-container">
      {/* 標籤頁 */}
      <div className="homepage-search-tabs">
        <div
          className={`homepage-search-tab ${
            activeTab === "regular" ? "active" : ""
          }`}
          onClick={() => setActiveTab("regular")}
        >
          常規檢索
        </div>
        <div
          className={`homepage-search-tab ${
            activeTab === "variant" ? "active" : ""
          }`}
          onClick={() => setActiveTab("variant")}
        >
          異文檢索
        </div>
        <div
          className={`homepage-search-tab ${
            activeTab === "milvus" ? "active" : ""
          }`}
          onClick={() => setActiveTab("milvus")}
        >
          語義檢索
        </div>
        <div
          className={`homepage-search-tab ${
            activeTab === "advanced" ? "active" : ""
          }`}
          onClick={() => setActiveTab("advanced")}
        >
          高級檢索
        </div>
      </div>

      {/* 搜索表單 */}
      <form onSubmit={handleSubmit}>
        {activeTab === "regular" && (
          <div className="homepage-search-input-container">
            <select
              className="homepage-search-select"
              value={searchField}
              onChange={(e) => setSearchField(e.target.value)}
            >
              <option value="all_fields">搜本庫</option>
              <option value="full_text">全文</option>
              <option value="literature">文獻名</option>
              <option value="author">作者</option>
              <option value="title">標題</option>
            </select>
            <input
              type="text"
              className="homepage-search-input"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="請輸入檢索內容"
            />
            <button type="submit" className="homepage-search-button">
              搜索
            </button>
          </div>
        )}

        {activeTab === "variant" && (
          <div className="homepage-search-variant-container">
            <textarea
              className="homepage-search-variant-input"
              value={variantQuery}
              onChange={(e) => setVariantQuery(e.target.value)}
              placeholder="輸入一段文字，系統將查找相似但不完全相同的文本片段。"
            />
            <button type="submit" className="homepage-search-button">
              搜索
            </button>
          </div>
        )}

        {activeTab === "milvus" && (
          <div className="homepage-search-milvus-container">
            <textarea
              className="homepage-search-milvus-input"
              value={milvusQuery}
              onChange={(e) => setMilvusQuery(e.target.value)}
              placeholder="語義檢索利用向量數據庫查找語義相似的文本段落。&#10;輸入一段文字，系統將查找語義相近的文本片段，能夠發現更多潛在異文。"
            />
            <button type="submit" className="homepage-search-button">
              搜索
            </button>
          </div>
        )}

        {activeTab === "advanced" && (
          <div className="homepage-search-advanced-container">
            {advancedQueries.map((query, index) => (
              <div
                key={index}
                className={`homepage-search-advanced-row ${
                  index === 0 ? "first-row" : ""
                }`}
              >
                {index > 0 && (
                  <select
                    className="homepage-search-advanced-operator"
                    value={query.operator}
                    onChange={(e) =>
                      handleQueryChange(index, "operator", e.target.value)
                    }
                  >
                    <option value="AND">AND</option>
                    <option value="OR">OR</option>
                  </select>
                )}
                <select
                  className="homepage-search-advanced-select"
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
                  className="homepage-search-advanced-input"
                  value={query.value}
                  onChange={(e) =>
                    handleQueryChange(index, "value", e.target.value)
                  }
                  placeholder="請輸入"
                />
                {advancedQueries.length > 1 && (
                  <button
                    type="button"
                    className="homepage-search-remove-condition"
                    onClick={() => handleRemoveQuery(index)}
                  >
                    <svg viewBox="0 0 24 24" fill="currentColor">
                      <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" />
                    </svg>
                  </button>
                )}
              </div>
            ))}
            <div className="homepage-search-advanced-actions">
              <button
                type="button"
                className="homepage-search-add-condition"
                onClick={handleAddQuery}
              >
                + 添加條件
              </button>
              <button
                type="button"
                className="homepage-search-reset-condition"
                onClick={handleResetConditions}
              >
                重置條件
              </button>
              <button type="submit" className="homepage-search-advanced-submit">
                檢索
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}

function MainPageSearch() {
  const [searchText, setSearchText] = useState("");
  const navigate = useNavigate();

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchText.trim()) return;

    try {
      navigate("/EsSearch", {
        state: {
          searchQuery: searchText,
          searchType: "basic",
          searchField: "all_fields",
        },
      });
    } catch (error) {
      console.error("搜索出錯:", error);
    }
  };

  return (
    <form onSubmit={handleSearch}>
      <div className="input-container">
        <input
          type="text"
          name="text"
          className="input"
          placeholder="輸入查找內容..."
          autoComplete="off"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
        />
        <span className="icon" onClick={handleSearch}>
          <svg
            width="19px"
            height="19px"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <g id="SVGRepo_bgCarrier" strokeWidth={0} />
            <g
              id="SVGRepo_tracerCarrier"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <g id="SVGRepo_iconCarrier">
              <path
                opacity={1}
                d="M14 5H20"
                stroke="#000"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                opacity={1}
                d="M14 8H17"
                stroke="#000"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M21 11.5C21 16.75 16.75 21 11.5 21C6.25 21 2 16.75 2 11.5C2 6.25 6.25 2 11.5 2"
                stroke="#000"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                opacity={1}
                d="M22 22L20 20"
                stroke="#000"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          </svg>
        </span>
      </div>
    </form>
  );
}

export default App;

import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { useLocation } from "react-router-dom";
import SearchResultsBasic from "./SearchResults_basic";
import VariantResults from "./VariantResults";
import MilvusResults from "./MilvusResults";
import Modals from "./Modals";
import LoadingOverlay from "./LoadingOverlay";
import "./EsSearch.css";

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;
const endpoints = {
  regular: "/search/basic_search/",
  advanced: "/search/advanced_search/",
  variant: "/essearch/search/",
  milvus: "/search/similar_search_milvus/",
};

function EsSearch() {
  const { state, key } = useLocation();
  const [activeTab, setActiveTab] = useState("regular");
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [modalData, setModalData] = useState(null);
  const requestRef = useRef(null);

  const runSearch = useCallback(async (tab, payload) => {
    requestRef.current?.abort();
    const request = new AbortController();
    requestRef.current = request;
    setLoading(true);
    setResults(null);
    try {
      const { data } = await axios.post(`${API_BASE_URL}${endpoints[tab]}`, payload, {
        signal: request.signal,
      });
      if (request.signal.aborted) return;
      setResults(tab === "variant" || tab === "milvus" ? data : {
        ...data,
        results: data.results.map((item) => ({ ...item, score: 1 })),
      });
    } catch (error) {
      if (!request.signal.aborted) {
        setResults({ total: 0, results: [], error: error.response?.data?.error || "檢索失敗，請重試" });
      }
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (state?.searchType === "advanced" && state.advancedQueries) {
      setActiveTab("advanced");
      runSearch("advanced", { queries: state.advancedQueries });
    } else if (state?.searchQuery?.trim()) {
      const tab = ["variant", "milvus"].includes(state.searchType) ? state.searchType : "regular";
      setActiveTab(tab);
      runSearch(tab, tab === "regular"
        ? { query: state.searchQuery, search_field: state.searchField || "all_fields" }
        : { query: state.searchQuery, search_type: tab });
    } else {
      setActiveTab("regular");
      setResults(null);
      setLoading(false);
    }
    return () => requestRef.current?.abort();
  }, [key, state, runSearch]);

  const changeTab = (tab) => {
    if (tab === activeTab) return;
    requestRef.current?.abort();
    setLoading(false);
    setResults(null);
    setActiveTab(tab);
  };

  const compare = (original, variant) => setModalData({ original, variant });

  return (
    <div className="search-app-container">
      <main className="search-main-content">
        <div className="search-results-panel">
          <SearchResultsBasic
            key={key}
            activeTab={activeTab}
            onTabChange={changeTab}
            loading={loading}
            results={results}
            initialState={state}
            onSearch={({ searchText, searchField, docIds }) =>
              runSearch("regular", {
                query: searchText,
                search_field: searchField,
                filters: docIds ? { doc_ids: docIds } : {},
              })}
            onAdvancedSearch={({ queries, filters }) => runSearch("advanced", { queries, filters })}
            onVariantSearch={(query) => runSearch("variant", { query, search_type: "variant" })}
            onMilvusSearch={(query) => runSearch("milvus", { query })}
          >
            {activeTab === "variant" && !loading && <VariantResults results={results} onCompare={compare} />}
            {activeTab === "milvus" && !loading && <MilvusResults results={results} onCompare={compare} />}
          </SearchResultsBasic>
        </div>
      </main>
      <Modals modalData={modalData} dbInfo={null} onClose={() => setModalData(null)} />
      <LoadingOverlay loading={loading} />
    </div>
  );
}

export default EsSearch;

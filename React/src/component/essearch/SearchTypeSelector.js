import React from "react";
import { Form } from "react-bootstrap";

const searchTypes = [
  { value: "basic", label: "基本檢索" },
  { value: "fulltext", label: "全文檢索" },
  { value: "fuzzy", label: "模糊檢索" },
  { value: "highlight", label: "高亮檢索" },
  { value: "variant", label: "異文檢索" },
];

const SearchTypeSelector = ({ searchType, onSearchTypeChange }) => {
  return (
    <div className="search-type-selector">
      <button
        className={`search-type-btn ${searchType === 'normal' ? 'active' : ''}`}
        onClick={() => onSearchTypeChange('normal')}
      >
        普通檢索
      </button>
      <button
        className={`search-type-btn ${searchType === 'fuzzy' ? 'active' : ''}`}
        onClick={() => onSearchTypeChange('fuzzy')}
      >
        模糊檢索
      </button>
      <button
        className={`search-type-btn ${searchType === 'fulltext' ? 'active' : ''}`}
        onClick={() => onSearchTypeChange('fulltext')}
      >
        全文檢索
      </button>
    </div>
  );
};

export default SearchTypeSelector;

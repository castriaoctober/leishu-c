import "./FilterPanel.css";

const FilterPanel = ({ filters, setFilters, onReindex, onDbInfo }) => {
  const categoryTypes = [
    { value: "", label: "所有" },
    { value: "廣義類書", label: "廣義類書" },
    { value: "狹義類書", label: "狹義類書" },
    { value: "史記", label: "史記" },
  ];

  const specificCategories = [
    { value: "", label: "所有" },
    { value: "傳記", label: "傳記" },
    { value: "姓名書", label: "姓名書" },
    { value: "譜牒", label: "譜牒" },
    { value: "韻書", label: "韻書" },
    { value: "綜合性類書", label: "綜合性類書" },
    { value: "專書性類書", label: "專書性類書" },
    { value: "史記全文", label: "史記全文" },
  ];

  const documentTypes = [
    { value: "", label: "所有" },
    { value: "類事", label: "類事" },
    { value: "類文", label: "類文" },
    { value: "事文一體", label: "事文一體" },
    { value: "古籍", label: "古籍" },
  ];

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters((prev) => ({ ...prev, [name]: value }));
  };

  const clearFilters = () => {
    setFilters({
      category_type: "",
      specific_category: "",
      document_type: "",
      compilation_time: "",
      publication_time: "",
    });
  };

  return (
    <div className="es-filter-container">
      <div className="es-filter-header">過濾條件</div>
      <div className="es-filter-content">
        <div className="es-filter-group">
          <label htmlFor="categoryTypeFilter" className="es-filter-label">
            類別
          </label>
          <select
            id="categoryTypeFilter"
            className="es-filter-control es-filter-select"
            name="category_type"
            value={filters.category_type}
            onChange={handleFilterChange}
          >
            {categoryTypes.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="es-filter-group">
          <label htmlFor="specificCategoryFilter" className="es-filter-label">
            具體類別
          </label>
          <select
            id="specificCategoryFilter"
            className="es-filter-control es-filter-select"
            name="specific_category"
            value={filters.specific_category}
            onChange={handleFilterChange}
          >
            {specificCategories.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="es-filter-group">
          <label htmlFor="documentTypeFilter" className="es-filter-label">
            文檔類型
          </label>
          <select
            id="documentTypeFilter"
            className="es-filter-control es-filter-select"
            name="document_type"
            value={filters.document_type}
            onChange={handleFilterChange}
          >
            {documentTypes.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="es-filter-group">
          <label htmlFor="compilationTimeFilter" className="es-filter-label">
            時間
          </label>
          <input
            type="text"
            id="compilationTimeFilter"
            className="es-filter-control es-time-input"
            name="compilation_time"
            value={filters.compilation_time}
            onChange={handleFilterChange}
            placeholder="例如:明朝、清朝、西漢"
          />
        </div>

        {/* <div className="form-group">
          <label htmlFor="publicationTimeFilter" className="es-filter-label">
            出版時間
          </label>
          <input
            type="text"
            id="publicationTimeFilter"
            className="es-time-input"
            name=" publication_time"
            value={filters.publication_time}
            onChange={handleFilterChange}
            placeholder="例如:1800年代、西漢"
          />
        </div> */}

        <div className="es-filter-actions">
          <button
            className="es-filter-action es-filter-reset"
            onClick={clearFilters}
            title="清除所有過濾條件"
          >
            <span className="filter-action-icon">↺</span> 清除條件
          </button>

          <button
            className="es-filter-action es-filter-reindex"
            onClick={onReindex}
            title="使用當前篩選條件重新搜索"
          >
            <span className="filter-action-icon">⟳</span> 重新搜索
          </button>

          <button
            className="es-filter-action es-filter-dbinfo"
            onClick={onDbInfo}
            title="查看數據庫詳細信息"
          >
            <span className="filter-action-icon">ℹ</span> 數據信息
          </button>
        </div>
      </div>
    </div>
  );
};

export default FilterPanel;

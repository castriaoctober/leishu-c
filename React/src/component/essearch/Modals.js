import "./Modals.css";

const Modals = ({ modalData, dbInfo, onClose }) => {
  const analyzeTextDifference = (text1, text2) => {
    // 簡化的差異分析
    const diff = [];
    const maxLength = Math.max(text1.length, text2.length);

    for (let i = 0; i < maxLength; i++) {
      if (text1[i] !== text2[i]) {
        diff.push({
          position: i + 1,
          original: text1[i] || "(無)",
          variant: text2[i] || "(無)",
        });
      }
    }

    return diff;
  };

  return (
    <>
      {/* 文本比較模態框 */}
      {modalData && (
        <div className="modal-overlay">
          <div className="modal-container">
            <div className="modal-header">
              <h3>異文比較</h3>
              <button className="close-btn" onClick={onClose}>
                ×
              </button>
            </div>
            <div className="modal-body">
              <div className="text-comparison">
                <div className="text-column">
                  <h4>原文</h4>
                  <div className="text-content">{modalData.original}</div>
                </div>
                <div className="text-column">
                  <h4>異文</h4>
                  <div className="text-content">{modalData.variant}</div>
                </div>
              </div>

              <div className="difference-analysis">
                <h4>差異分析</h4>
                <div className="difference-content">
                  {analyzeTextDifference(modalData.original, modalData.variant)
                    .length > 0 ? (
                    <table>
                      <thead>
                        <tr>
                          <th>位置</th>
                          <th>原文</th>
                          <th>異文</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analyzeTextDifference(
                          modalData.original,
                          modalData.variant
                        ).map((diff, index) => (
                          <tr key={index}>
                            <td>{diff.position}</td>
                            <td>{diff.original}</td>
                            <td>{diff.variant}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p>兩段文字完全相同</p>
                  )}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={onClose}>
                關閉
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 數據庫信息模態框 */}
      {dbInfo && (
        <div className="modal-overlay">
          <div className="modal-container">
            <div className="modal-header">
              <h3>數據庫信息</h3>
              <button className="close-btn" onClick={onClose}>
                ×
              </button>
            </div>
            <div className="modal-body">
              {dbInfo.error ? (
                <div className="error-message">{dbInfo.error}</div>
              ) : (
                <table className="db-info-table">
                  <tbody>
                    <tr>
                      <th>文檔記錄數</th>
                      <td>{dbInfo.Documents_count || 0}</td>
                    </tr>
                    <tr>
                      <th>頁面記錄數</th>
                      <td>{dbInfo.Pages_count || 0}</td>
                    </tr>
                    <tr>
                      <th>全文記錄數</th>
                      <td>{dbInfo.Full_Text_count || 0}</td>
                    </tr>
                    <tr>
                      <th>史記全文記錄數</th>
                      <td>{dbInfo.shihan_count || 0}</td>
                    </tr>
                    <tr>
                      <th>一級標題數</th>
                      <td>{dbInfo.H1_count || 0}</td>
                    </tr>
                    <tr>
                      <th>二級標題數</th>
                      <td>{dbInfo.H2_count || 0}</td>
                    </tr>
                    <tr>
                      <th>三級標題數</th>
                      <td>{dbInfo.H3_count || 0}</td>
                    </tr>
                    <tr>
                      <th>四級標題數</th>
                      <td>{dbInfo.H4_count || 0}</td>
                    </tr>
                    <tr>
                      <th>沒有頁面的文檔數</th>
                      <td>{dbInfo.documents_without_pages || 0}</td>
                    </tr>
                    <tr>
                      <th>沒有全文的頁面數</th>
                      <td>{dbInfo.pages_without_fulltext || 0}</td>
                    </tr>
                    <tr>
                      <th>Elasticsearch索引文檔數</th>
                      <td>{dbInfo.es_doc_count || 0}</td>
                    </tr>
                  </tbody>
                </table>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={onClose}>
                關閉
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Modals;

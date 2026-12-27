import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import "./CompareView.css";

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;

const CompareView = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { items: initialItems } = location.state || { items: [] };
  const [items, setItems] = useState(initialItems);
  const [fullTexts, setFullTexts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [draggedIndex, setDraggedIndex] = useState(null);

  // 函數：移除高亮標籤
  const removeHighlightTags = (text) => {
    if (!text) return text;
    return text
      .replace(/<span class="highlight">/g, "")
      .replace(/<\/span>/g, "");
  };

  // 獲取全文內容
  useEffect(() => {
    const fetchFullTexts = async () => {
      console.log("開始獲取全文內容");
      console.log("待處理的項目:", items);

      if (!items || items.length === 0) {
        console.warn("沒有需要對比的項目");
        setLoading(false);
        return;
      }

      try {
        // 構建批量請求數據，包含所有可能的定位信息
        const requestData = items.map((item) => {
          // 創建清理後的item副本
          const cleanItem = {
            doc_id: item.doc_id,
            page_id: item.page_id,
            title_id: item.title_id,
            page_number: item.page_number,
            page_type: item.page_type,
            sentence: item.sentence, // 添加匹配句段，用於高亮
            fulltext_id: item.fulltext_id || item.full_text_id,
            full_text_id: item.full_text_id || item.fulltext_id,
            // 移除所有可能包含高亮標籤的字段
            doc_title: removeHighlightTags(item.doc_title),
            title_name: removeHighlightTags(item.title_name),
            author_name: removeHighlightTags(item.author_name),
            author_org: removeHighlightTags(item.author_org),
            full_text: removeHighlightTags(item.full_text),
            // 添加預覽文本，用於精確匹配
            preview_text: removeHighlightTags(item.full_text),
          };

          console.log("處理文本數據:", {
            text_page_id: cleanItem.page_id,
            item: cleanItem,
          });

          return cleanItem;
        });

        console.log("發送批量請求數據:", requestData);

        // 發送批量請求獲取全文內容
        const response = await axios.post(
          `${API_BASE_URL}/search/get_compare_texts/`,
          { items: requestData }
        );

        console.log("獲取到全文數據響應:", response.data);

        if (response.data.success) {
          if (response.data.texts.length !== items.length) {
            console.warn(
              "返回的數據不完整，請求了",
              items.length,
              "條數據，但只返回了",
              response.data.texts.length,
              "條"
            );
          }
          setFullTexts(response.data.texts);
          console.log("設置全文數據:", response.data.texts);
        } else {
          console.error("獲取全文數據失敗:", response.data.error);
        }
      } catch (error) {
        console.error("獲取全文過程中發生錯誤:", {
          error: error.message,
          stack: error.stack,
        });
      } finally {
        setLoading(false);
        console.log("完成全文加載，當前狀態:", {
          loading: false,
          fullTextsSize: fullTexts.length,
        });
      }
    };

    fetchFullTexts();
  }, [items]);

  // 添加一個 useEffect 來監聽 fullTexts 的變化
  useEffect(() => {
    console.log("全文數據已更新:", {
      loading,
      fullTextsSize: fullTexts.length,
      fullTexts,
    });
  }, [fullTexts, loading]);

  const sanitizeHtml = (html) => {
    if (!html) return "";
    return html
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(
        /&lt;em class='highlight'&gt;(.*?)&lt;\/em&gt;/g,
        '<span class="highlight">$1</span>'
      );
  };

  const renderHighlightedContent = (content) => {
    if (!content) return "無預覽內容";

    const sanitized = sanitizeHtml(content);
    return (
      <div
        className="result-content"
        dangerouslySetInnerHTML={{ __html: sanitized }}
      />
    );
  };

  // 處理返回按鈕點擊
  const handleBack = () => {
    navigate(-1);
  };

  // 處理移除卡片
  const handleRemoveItem = (indexToRemove) => {
    const newItems = items.filter((_, index) => index !== indexToRemove);
    const newFullTexts = fullTexts.filter(
      (_, index) => index !== indexToRemove
    );
    setItems(newItems);
    setFullTexts(newFullTexts);
  };

  // 拖拽開始
  const handleDragStart = (e, index) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = "move";
  };

  // 拖拽結束
  const handleDragEnd = () => {
    setDraggedIndex(null);
  };

  // 拖拽懸停
  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  // 拖拽放置
  const handleDrop = (e, dropIndex) => {
    e.preventDefault();

    if (draggedIndex === null || draggedIndex === dropIndex) return;

    const newItems = [...items];
    const newFullTexts = [...fullTexts];

    // 移動項目
    const draggedItem = newItems[draggedIndex];
    const draggedText = newFullTexts[draggedIndex];

    newItems.splice(draggedIndex, 1);
    newFullTexts.splice(draggedIndex, 1);

    newItems.splice(dropIndex, 0, draggedItem);
    newFullTexts.splice(dropIndex, 0, draggedText);

    setItems(newItems);
    setFullTexts(newFullTexts);
    setDraggedIndex(null);
  };

  // 處理跳轉到原文閱讀
  const handleReadOriginal = (item) => {
    console.log("跳轉到原文閱讀:", {
      doc_id: item.doc_id,
      page_id: item.page_id,
      title_id: item.title_id,
      page_number: item.page_number,
      page_type: item.page_type,
      full_text_id: item.full_text_id,
    });

    if (item.doc_id) {
      navigate(`/book/${item.doc_id}/read`, {
        state: {
          page_id: item.page_id,
          title_id: item.title_id,
          page_number: item.page_number,
          page_type: item.page_type,
          full_text_id: item.full_text_id, // 添加具體的文本ID
          highlight_text: removeHighlightTags(item.full_text), // 移除高亮標籤後的預覽文本
        },
      });
    } else {
      console.warn("無法跳轉：缺少doc_id");
    }
  };

  // 高亮文本內容
  const highlightText = (text, sentence) => {
    if (!text || !sentence) return text;

    try {
      // 去除句子中的標點符號，以便更好地匹配
      const cleanSentence = sentence.replace(
        /[。，、；：""''「」『』（）［］【】《》〈〉・…—～·]/g,
        ""
      );

      // 創建正則表達式，用於匹配句子中的關鍵字
      const keywords = cleanSentence
        .split("")
        .map((char) => char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join("");
      const regex = new RegExp(`(${keywords})`, "g");

      // 替換匹配的文本為帶高亮的版本
      return text.replace(regex, '<span class="highlight">$1</span>');
    } catch (error) {
      console.error("高亮處理出錯:", error);
      return text;
    }
  };

  // 渲染單個文本段落（參考BookReader的renderTextParagraph）
  const renderTextParagraph = (text, index, matchingSentence) => {
    const isSubtitle = text.related_id === null && text.text_type !== "註疏";

    // 如果是註疏類型，可以選擇是否顯示（這裡默認顯示）
    // if (text.text_type === "註疏" && !showAnnotations) {
    //   return null;
    // }

    const paragraphStyle = {
      marginBottom: "1em",
      color: text.text_type === "註疏" ? "#666" : "inherit",
      textAlign: "left",
      fontWeight: isSubtitle ? "600" : "400",
      fontSize: isSubtitle ? "22px" : "18px",
      marginTop: isSubtitle ? "1.5em" : "0",
      lineHeight: "1.6",
    };

    const highlightedText = highlightText(text.text, matchingSentence);

    return (
      <p key={index} style={paragraphStyle} data-text-id={text.text_id}>
        {text.text_type === "註疏" && <strong>[注] </strong>}
        <span dangerouslySetInnerHTML={{ __html: highlightedText }} />
      </p>
    );
  };

  // 渲染頁面全文內容
  const renderFullText = (textData, matchingSentence) => {
    console.log("renderFullText 被調用:", {
      textData,
      matchingSentence,
    });

    if (!textData.full_texts) {
      console.error("頁面數據格式錯誤:", textData);
      return <div>數據格式錯誤</div>;
    }

    return (
      <div className="compare-item-full-content">
        {textData.full_texts.map((text, index) => {
          console.log("渲染文本塊:", {
            index,
            type: text.text_type,
            length: text.text?.length,
            text: text.text?.substring(0, 50) + "...",
          });

          return renderTextParagraph(text, index, matchingSentence);
        })}
      </div>
    );
  };

  if (!items || items.length === 0) {
    console.warn("沒有可對比的文本");
    return (
      <div className="compare-empty">
        <p>沒有可供對比的文本</p>
        <button onClick={handleBack} className="compare-back-btn">
          返回
        </button>
      </div>
    );
  }

  if (loading) {
    console.log("正在加載中...");
    return (
      <div className="compare-loading">
        <p>正在加載文本內容...</p>
      </div>
    );
  }

  console.log("準備渲染對比視圖:", {
    items_count: items.length,
    loaded_texts: fullTexts.length,
  });

  return (
    <div className="compare-container">
      <div className="compare-header">
        <button onClick={handleBack} className="compare-back-btn">
          返回
        </button>
        <h2>對比閱讀頁</h2>
      </div>

      <div className="compare-content">
        {/* <div className="compare-scroll-container" ref={(ref) => window.compareScrollContainer = ref}> */}
        <div className="compare-scroll-container">
          <div className="compare-grid">
            {fullTexts.map((textData, index) => {
              // 找到對應的item數據
              const item = items.find(
                (item) => item.page_id === textData.page_id
              );

              console.log("處理文本數據:", {
                text_page_id: textData.page_id,
                item: item,
              });

              return (
                <div
                  key={index}
                  className={`compare-item ${
                    draggedIndex === index ? "dragging" : ""
                  }`}
                  draggable
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragEnd={handleDragEnd}
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, index)}
                >
                  <div className="compare-item-drag-handle">
                    <div className="drag-dots">
                      <div className="dot-row">
                        <span></span>
                        <span></span>
                        <span></span>
                      </div>
                      <div className="dot-row">
                        <span></span>
                        <span></span>
                        <span></span>
                      </div>
                    </div>
                  </div>
                  <div className="compare-item-header">
                    <div>
                      <h3>
                        {item?.doc_title || textData?.doc_title || "未知文獻"}
                      </h3>
                      <div className="compare-item-meta">
                        {item?.dynasty || textData?.dynasty || "未知"} ·{" "}
                        {item?.author_name || textData?.author_name || "未知"} ·{" "}
                        {item?.doc_specific_category ||
                          textData?.doc_specific_category ||
                          "未知"}{" "}
                        · {item?.doc_theme || textData?.doc_theme || "未知"}
                        {textData?.page_number && (
                          <>
                            {" "}
                            · 頁碼: {textData.page_number}
                            {textData?.page_type || ""}
                          </>
                        )}
                        {item?.similarity && (
                          <> · 相似度: {item.similarity.toFixed(4)}</>
                        )}
                      </div>
                    </div>
                    <div className="compare-item-actions">
                      <button
                        className="compare-remove-btn"
                        onClick={() => handleRemoveItem(index)}
                      >
                        移除
                      </button>
                      <button
                        onClick={() => handleReadOriginal(textData)}
                        className="compare-read-btn"
                      >
                        查看原文
                      </button>
                    </div>
                  </div>

                  <div className="compare-item-content">
                    {textData ? (
                      <>
                        {console.log("渲染文本數據:", textData)}
                        {renderFullText(textData, item?.sentence)}
                      </>
                    ) : (
                      <div className="compare-item-content-text">加載中...</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CompareView;

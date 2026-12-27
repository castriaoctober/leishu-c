import React, { useState } from 'react';
import './ResourceManager.css';

function ResourceManager() {
  // 示例數據
  const [books] = useState([
    {
      id: 1,
      title: '論語',
      author: '孔子及其弟子',
      dynasty: '春秋戰國',
      uploadTime: '2024-03-20',
      chapters: [
        {
          id: 1,
          title: '學而篇',
          volume: '第一卷',
          uploadTime: '2024-03-20',
          status: '已完成'
        },
        {
          id: 2,
          title: '為政篇',
          volume: '第二卷',
          uploadTime: '2024-03-21',
          status: '已完成'
        }
      ]
    },
    {
      id: 2,
      title: '孟子',
      author: '孟子',
      dynasty: '戰國',
      uploadTime: '2024-03-19',
      chapters: [
        {
          id: 1,
          title: '梁惠王上',
          volume: '第一卷',
          uploadTime: '2024-03-19',
          status: '已完成'
        }
      ]
    }
  ]);

  const [selectedBook, setSelectedBook] = useState(null);
  const [showUploadBook, setShowUploadBook] = useState(false);
  const [showUploadChapter, setShowUploadChapter] = useState(false);

  const handleUploadBook = () => {
    setShowUploadBook(true);
  };

  const handleUploadChapter = () => {
    setShowUploadChapter(true);
  };

  return (
    <div className="resource-manager">
      {/* 左側目錄 */}
      <div className="resource-sidebar">
        <div className="sidebar-header">
          <h2>書籍目錄</h2>
          <button className="upload-btn" onClick={handleUploadBook}>
            上傳新書
          </button>
        </div>
        <div className="books-list">
          {books.map(book => (
            <div 
              key={book.id} 
              className={`book-item ${selectedBook?.id === book.id ? 'selected' : ''}`}
              onClick={() => setSelectedBook(book)}
            >
              <h3>{book.title}</h3>
              <p className="book-meta">
                {book.author} · {book.dynasty}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* 右側內容 */}
      <div className="resource-content">
        {selectedBook ? (
          <>
            <div className="content-header">
              <h2>{selectedBook.title}</h2>
              <button className="upload-btn" onClick={handleUploadChapter}>
                上傳新內容
              </button>
            </div>
            
            <div className="chapters-list">
              <h3>已上傳章節</h3>
              <div className="chapters-grid">
                {selectedBook.chapters.map(chapter => (
                  <div key={chapter.id} className="chapter-card">
                    <h4>{chapter.title}</h4>
                    <p className="chapter-volume">{chapter.volume}</p>
                    <p className="chapter-status">{chapter.status}</p>
                    <p className="chapter-time">上傳於 {chapter.uploadTime}</p>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="content-placeholder">
            <p>請從左側選擇要查看的書籍</p>
          </div>
        )}
      </div>

      {/* 上傳新書彈窗 */}
      {showUploadBook && (
        <div className="modal">
          <div className="modal-content">
            <h3>上傳新書</h3>
            <form>
              <div className="form-group">
                <label>書名</label>
                <input type="text" placeholder="請輸入書名" />
              </div>
              <div className="form-group">
                <label>作者</label>
                <input type="text" placeholder="請輸入作者" />
              </div>
              <div className="form-group">
                <label>朝代</label>
                <input type="text" placeholder="請輸入朝代" />
              </div>
              <div className="form-group">
                <label>文件</label>
                <input type="file" accept=".txt,.pdf" />
              </div>
              <div className="modal-buttons">
                <button type="submit">上傳</button>
                <button type="button" onClick={() => setShowUploadBook(false)}>取消</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 上傳新章節彈窗 */}
      {showUploadChapter && selectedBook && (
        <div className="modal">
          <div className="modal-content">
            <h3>為《{selectedBook.title}》上傳新內容</h3>
            <form>
              <div className="form-group">
                <label>章節名</label>
                <input type="text" placeholder="請輸入章節名" />
              </div>
              <div className="form-group">
                <label>卷數</label>
                <input type="text" placeholder="請輸入卷數" />
              </div>
              <div className="form-group">
                <label>文件</label>
                <input type="file" accept=".txt,.pdf" />
              </div>
              <div className="modal-buttons">
                <button type="submit">上傳</button>
                <button type="button" onClick={() => setShowUploadChapter(false)}>取消</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default ResourceManager;
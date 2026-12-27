import './LoadingOverlay.css';

const LoadingOverlay = ({ loading }) => {
  if (!loading) return null;

  return (
    <div className="loading-overlay">
      <div className="loading-content">
        <div className="spinner"></div>
        <div className="loading-text">處理中，請稍候...</div>
      </div>
    </div>
  );
};

export default LoadingOverlay;
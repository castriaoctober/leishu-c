// 工具函數
export const formatDate = (dateString) => {
  if (!dateString) return "";
  const date = new Date(dateString);
  return date.toLocaleDateString("zh-CN");
};

export const truncateText = (text, length = 200) => {
  if (!text) return "";
  return text.length > length ? text.substring(0, length) + "..." : text;
};

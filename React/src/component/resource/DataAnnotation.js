import React, { useState, useEffect } from "react";
import {
  Tabs,
  Input,
  Button,
  Form,
  Row,
  Col,
  Divider,
  Typography,
  notification,
  Table,
  Select,
  message,
} from "antd";
import axios from "axios";
import "./DataAnnotation.css";

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;

// 配置axios默認值
axios.defaults.baseURL = `${API_BASE_URL}`;

// 配置CSRF token
axios.defaults.withCredentials = true; // 允許跨域請求攜帶cookie
axios.defaults.xsrfCookieName = "csrftoken";
axios.defaults.xsrfHeaderName = "X-CSRFToken";

const { TabPane } = Tabs;
const { TextArea } = Input;
const { Title } = Typography;

function DataAnnotation() {
  // 當前活動標籤
  const [activeTab, setActiveTab] = useState("literature");

  // SQL查詢狀態
  const [sqlQuery, setSqlQuery] = useState("");
  const [queryResults, setQueryResults] = useState([]);
  const [queryColumns, setQueryColumns] = useState([]);

  // 編輯模式
  const [editMode, setEditMode] = useState(false);
  const [currentId, setCurrentId] = useState("");

  // 文件處理狀態
  const [fileProcessing, setFileProcessing] = useState(false);

  // 表單數據
  const [formData, setFormData] = useState({
    // 文獻字段
    doc_id: "",
    doc_title: "",
    doc_specific_category: "",
    doc_origin_id: "",
    doc_style: "",
    doc_type: "",
    doc_image: "",
    doc_theme: "",
    dynasty: "",
    compilation_time: "",
    printing_time: "",
    publication_time: "",
    completeness: "",
    source: "",

    // 編纂者字段
    author_id: "",
    author_name: "",
    author_org: "",

    // 文獻-編纂者關係字段
    da_id: "",
    doc_id_relation: "",
    author_id_relation: "",
    role: "",

    // 標題字段
    title_id: "",
    title_order: "",
    doc_id_title: "",
    title_name: "",
    title_level: "",
    parent_id: "",

    // 全文字段
    selectedFile: null,
    fileContent: "",

    // 頁碼字段
    page_id: "",
    page_image: "",
    doc_id_page: "",
    title_id_page: "",
    full_text_id_list: "",
    page_number: "",
    page_type: "",

    // 其他選項卡的字段...
  });

  // 表單驗證規則
  const validationRules = {
    literature: {
      doc_title: { required: true, message: "請輸入文獻標題", maxLength: 255 },
      doc_specific_category: {
        required: true,
        message: "請輸入具體類別",
        maxLength: 100,
      },
      doc_type: { required: true, message: "請選擇文獻類型", maxLength: 50 },
      doc_style: { maxLength: 50 },
      doc_origin_id: { maxLength: 255 },
      doc_image: { maxLength: 255 },
      doc_theme: { maxLength: 255 },
      dynasty: { maxLength: 50 },
      compilation_time: { maxLength: 50 },
      printing_time: { maxLength: 50 },
      publication_time: { maxLength: 50 },
      completeness: { maxLength: 50 },
      source: { maxLength: 255 },
    },
    author: {
      author_name: { required: true, message: "請輸入作者姓名" },
    },
    literature_author: {
      doc_id_relation: { required: true, message: "請選擇文獻" },
      author_id_relation: { required: true, message: "請選擇作者" },
      role: { required: true, message: "請選擇角色" },
    },
    title: {
      doc_id_title: { required: true, message: "請選擇文獻" },
      title_name: { required: true, message: "請輸入標題名稱" },
      title_level: { required: true, message: "請選擇標題級別" },
      title_order: { required: true, message: "請輸入標題順序" },
    },
  };

  // 檢查必填字段
  const validateRequiredFields = () => {
    const rules = validationRules[activeTab];
    if (!rules) return true;

    const errors = [];
    Object.entries(rules).forEach(([field, rule]) => {
      const value = formData[field];

      // 檢查必填字段
      if (rule.required && !value) {
        errors.push(rule.message);
      }

      // 檢查字段長度
      if (rule.maxLength && value && value.length > rule.maxLength) {
        errors.push(`${field} 長度不能超過 ${rule.maxLength} 個字符`);
      }
    });

    if (errors.length > 0) {
      notification.error({
        message: "表單驗證失敗",
        description: errors.join("\n"),
      });
      return false;
    }
    return true;
  };

  // 處理表單輸入變化
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prevData) => ({
      ...prevData,
      [name]: value,
    }));
  };

  // 處理文件選擇變化
  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      console.log("選擇的文件:", file.name, "大小:", file.size);

      setFormData((prevData) => ({
        ...prevData,
        selectedFile: file,
      }));

      // 預覽文件內容
      const reader = new FileReader();
      reader.onload = (event) => {
        const content = event.target.result;
        try {
          // 嘗試解析JSON內容
          const jsonContent = JSON.parse(content);
          console.log("解析的JSON內容:", jsonContent);

          // 從JSON中提取必要信息
          if (Array.isArray(jsonContent) && jsonContent.length > 0) {
            const firstItem = jsonContent[0];
            console.log("第一個數據項:", firstItem);
            console.log("提取的doc_id:", firstItem.doc_id);
            console.log("提取的title_id:", firstItem.title_id);

            setFormData((prevData) => ({
              ...prevData,
              fileContent: content,
              doc_id_title: firstItem.doc_id || "",
              title_id: firstItem.title_id || "",
            }));
          } else {
            console.warn("JSON內容不是數組或為空");
          }
        } catch (error) {
          console.error("解析文件內容失敗:", error);
          notification.error({
            message: "文件格式錯誤",
            description: "請確保上傳的是有效的JSON文件",
          });
        }
      };
      reader.readAsText(file);
    }
  };

  // 執行SQL查詢
  const executeQuery = async () => {
    try {
      let endpoint = getEndpointByTab();

      const response = await axios.post(endpoint, {
        action: "query",
        sql: sqlQuery,
      });

      if (response.data.results) {
        setQueryResults(response.data.results);

        // 從結果中生成表格列
        if (response.data.results.length > 0) {
          const columns = Object.keys(response.data.results[0]).map((key) => ({
            title: key,
            dataIndex: key,
            key: key,
          }));
          setQueryColumns(columns);
        } else {
          setQueryColumns([]);
        }
      }
    } catch (error) {
      console.error("查詢失敗", error);
      notification.error({
        message: "查詢失敗",
        description: error.message,
      });
    }
  };

  // 根據當前標籤獲取API端點
  const getEndpointByTab = () => {
    switch (activeTab) {
      case "literature":
        return "/resource/document/";
      case "author":
        return "/resource/author/";
      case "literature_author":
        return "/resource/document_author/";
      case "title":
        return "/resource/title/";
      case "fulltext":
        return "/resource/fulltext/";
      case "page":
        return "/resource/page/";
      default:
        return "/resource/document/";
    }
  };

  // 加載數據用於編輯
  const loadDataForEdit = async () => {
    if (!currentId) {
      notification.warning({
        message: "請輸入ID",
        description: "請先輸入要加載的ID",
      });
      return;
    }

    try {
      let endpoint = getEndpointByTab();
      let idField = getIdFieldByTab();

      const response = await axios.post(endpoint, {
        action: "query",
        sql: `SELECT * FROM ${getTableNameByTab()} WHERE ${idField} = ${currentId}`,
      });

      if (response.data.results && response.data.results.length > 0) {
        const item = response.data.results[0];

        // 設置表單數據
        let newFormData = { ...formData };

        Object.keys(item).forEach((key) => {
          if (newFormData.hasOwnProperty(key)) {
            // 特殊處理文獻類型
            if (key === "doc_type") {
              newFormData[key] = item[key] === 1 ? "類書" : "引書";
            } else {
              newFormData[key] = item[key];
            }
          }
        });

        setFormData(newFormData);
        setEditMode(true);

        notification.success({
          message: "加載成功",
          description: "數據已成功加載",
        });
      } else {
        notification.warning({
          message: "未找到數據",
          description: `未找到ID為 ${currentId} 的數據`,
        });
      }
    } catch (error) {
      console.error("加載數據失敗", error);
      notification.error({
        message: "加載失敗",
        description: error.message,
      });
    }
  };

  // 獲取當前標籤對應的表名
  const getTableNameByTab = () => {
    switch (activeTab) {
      case "literature":
        return "documents";
      case "author":
        return "authors";
      case "literature_author":
        return "document_author_links";
      case "title":
        return "titles";
      case "fulltext":
        return "full_text_1";
      case "page":
        return "pages";
      default:
        return "documents";
    }
  };

  // 獲取當前標籤對應的ID字段名
  const getIdFieldByTab = () => {
    switch (activeTab) {
      case "literature":
        return "doc_id";
      case "author":
        return "author_id";
      case "literature_author":
        return "da_id";
      case "title":
        return "title_id";
      case "fulltext":
        return "full_text_id";
      case "page":
        return "page_id";
      default:
        return "doc_id";
    }
  };

  // 根據當前標籤獲取相關的表單數據
  const getDataByTab = () => {
    switch (activeTab) {
      case "literature":
        const data = {
          doc_title: formData.doc_title,
          doc_specific_category: formData.doc_specific_category,
          doc_type: formData.doc_type === "類書" ? 1 : 0,
        };

        // 只添加非空字段
        if (formData.doc_origin_id) data.doc_origin_id = formData.doc_origin_id;
        if (formData.doc_style) data.doc_style = formData.doc_style;
        if (formData.doc_image) data.doc_image = formData.doc_image;
        if (formData.doc_theme) data.doc_theme = formData.doc_theme;
        if (formData.dynasty) data.dynasty = formData.dynasty;
        if (formData.compilation_time)
          data.compilation_time = formData.compilation_time;
        if (formData.printing_time) data.printing_time = formData.printing_time;
        if (formData.publication_time)
          data.publication_time = formData.publication_time;
        if (formData.completeness) data.completeness = formData.completeness;
        if (formData.source) data.source = formData.source;

        return data;

      case "author":
        const authorData = {};
        if (formData.author_name) authorData.author_name = formData.author_name;
        if (formData.author_org) authorData.author_org = formData.author_org;
        return authorData;

      case "literature_author":
        const relationData = {};
        if (formData.doc_id_relation)
          relationData.doc_id = formData.doc_id_relation;
        if (formData.author_id_relation)
          relationData.author_id = formData.author_id_relation;
        if (formData.role) relationData.role = formData.role;
        return relationData;

      case "title":
        const titleData = {};
        if (formData.doc_id_title) titleData.doc_id = formData.doc_id_title;
        if (formData.title_order) titleData.title_order = formData.title_order;
        if (formData.title_name) titleData.title_name = formData.title_name;
        if (formData.title_level) titleData.title_level = formData.title_level;
        if (formData.parent_id) titleData.parent_id = formData.parent_id;
        return titleData;

      case "fulltext":
        if (!formData.fileContent) {
          throw new Error("請先上傳文件");
        }
        // 確保doc_id和title_id是數字類型
        const doc_id = parseInt(formData.doc_id_title, 10);
        const title_id = parseInt(formData.title_id, 10);

        if (isNaN(doc_id) || isNaN(title_id)) {
          throw new Error("doc_id和title_id必須是有效的數字");
        }

        return {
          action: "insert",
          doc_id: doc_id,
          title_id: title_id,
          file_content: formData.fileContent,
        };

      case "page":
        const pageData = {};
        if (formData.page_image) pageData.page_image = formData.page_image;
        if (formData.doc_id_page) pageData.doc_id = formData.doc_id_page;
        if (formData.title_id_page) pageData.title_id = formData.title_id_page;
        if (formData.full_text_id_list)
          pageData.full_text_id_list = formData.full_text_id_list;
        if (formData.page_number) pageData.page_number = formData.page_number;
        if (formData.page_type) pageData.page_type = formData.page_type;
        return pageData;

      default:
        return {};
    }
  };

  // 重置表單
  const resetForm = () => {
    setFormData({
      // 文獻字段
      doc_id: "",
      doc_title: "",
      doc_specific_category: "",
      doc_origin_id: "",
      doc_style: "",
      doc_type: "",
      doc_image: "",
      doc_theme: "",
      dynasty: "",
      compilation_time: "",
      printing_time: "",
      publication_time: "",
      completeness: "",
      source: "",

      // 編纂者字段
      author_id: "",
      author_name: "",
      author_org: "",

      // 文獻-編纂者關係字段
      da_id: "",
      doc_id_relation: "",
      author_id_relation: "",
      role: "",

      // 標題字段
      title_id: "",
      title_order: "",
      doc_id_title: "",
      title_name: "",
      title_level: "",
      parent_id: "",

      // 全文字段
      selectedFile: null,
      fileContent: "",

      // 頁碼字段
      page_id: "",
      page_image: "",
      doc_id_page: "",
      title_id_page: "",
      full_text_id_list: "",
      page_number: "",
      page_type: "",

      // 其他選項卡的字段...
    });
    setEditMode(false);
    setCurrentId("");
  };

  // 插入數據
  const insertData = async () => {
    try {
      let endpoint = getEndpointByTab();
      let data = getDataByTab();

      // 添加action字段
      data = {
        ...data,
        action: "insert",
      };

      console.log("準備發送的數據:", {
        endpoint,
        data: {
          ...data,
          file_content: data.file_content
            ? data.file_content.substring(0, 100) + "..."
            : null,
        },
      });

      const response = await axios.post(endpoint, data);
      console.log("服務器響應:", response.data);

      // 檢查響應狀態
      console.log("響應狀態:", response.data.status);
      console.log("當前標籤頁:", activeTab);

      if (response.data.status === "success") {
        let message = "";
        let description = "";

        // 根據不同的標籤頁顯示不同的成功信息
        switch (activeTab) {
          case "literature":
            message = "文獻數據插入成功";
            description = `文獻ID: ${response.data.inserted_id || "未知"}`;
            break;
          case "author":
            message = "編纂者數據插入成功";
            description = `編纂者ID: ${response.data.inserted_id || "未知"}`;
            break;
          case "literature_author":
            message = "文獻-編纂者關係插入成功";
            description = `關係ID: ${response.data.inserted_id || "未知"}`;
            break;
          case "title":
            message = "標題數據插入成功";
            description = `標題ID: ${response.data.inserted_id || "未知"}`;
            break;
          case "fulltext":
            message = "全文數據插入成功";
            if (response.data.stats) {
              const stats = response.data.stats;
              description =
                `新增全文數據: ${stats.full_text_added || 0} 條\n` +
                `新增頁面數據: ${stats.pages_added || 0} 條\n` +
                `新增文獻數據: ${stats.documents_added || 0} 條`;

              if (stats.text_type_stats) {
                description += "\n\n文本類型統計:\n";
                stats.text_type_stats.forEach(([type, count]) => {
                  description += `${type}: ${count} 條\n`;
                });
              }

              if (stats.page_type_stats) {
                description += "\n頁面類型統計:\n";
                stats.page_type_stats.forEach(([type, count]) => {
                  description += `${type}: ${count} 條\n`;
                });
              }
            }
            break;
          default:
            message = "數據插入成功";
            description = "操作已完成";
        }

        console.log("準備顯示的通知:", { message, description });

        // 使用message組件顯示成功消息
        message.success({
          content: `${message}\n${description}`,
          duration: 10,
          style: {
            marginTop: "20vh",
          },
        });

        resetForm();
      } else {
        console.error("服務器返回錯誤:", response.data);
        message.error({
          content: response.data.message || "未知錯誤",
          duration: 10,
          style: {
            marginTop: "20vh",
          },
        });
      }
    } catch (error) {
      console.error("插入數據失敗，詳細錯誤:", {
        message: error.message,
        response: error.response?.data,
        status: error.response?.status,
        data: error.response?.data,
      });
      message.error({
        content: error.response?.data?.message || error.message,
        duration: 10,
        style: {
          marginTop: "20vh",
        },
      });
    }
  };

  // 更新數據
  const updateData = async () => {
    if (!editMode || !currentId) {
      notification.warning({
        message: "無法更新",
        description: "請先加載要更新的數據",
      });
      return;
    }

    try {
      let endpoint = getEndpointByTab();
      let idField = getIdFieldByTab();

      let data = {
        action: "update",
        [idField]: currentId,
        ...getDataByTab(),
      };

      const response = await axios.post(endpoint, data);

      if (response.data.success) {
        notification.success({
          message: "更新成功",
          description: "數據已成功更新",
        });
      } else {
        notification.error({
          message: "更新失敗",
          description: response.data.message || "未知錯誤",
        });
      }
    } catch (error) {
      console.error("更新數據失敗", error);
      notification.error({
        message: "更新失敗",
        description: error.message,
      });
    }
  };

  // 提交表單
  const handleSubmit = async () => {
    if (!validateRequiredFields()) {
      return;
    }

    if (editMode) {
      await updateData();
    } else {
      await insertData();
    }
  };

  // 枚舉類型選項
  const enumOptions = {
    doc_specific_category: [
      { value: "傳記", label: "傳記" },
      { value: "姓名書", label: "姓名書" },
      { value: "譜牒", label: "譜牒" },
      { value: "韻書", label: "韻書" },
      { value: "綜合性類書", label: "綜合性類書" },
      { value: "專書性類書", label: "專書性類書" },
    ],
    doc_style: [
      { value: "類事", label: "類事" },
      { value: "類文", label: "類文" },
      { value: "事文一體", label: "事文一體" },
    ],
    completeness: [
      { value: "全本", label: "全本" },
      { value: "殘本", label: "殘本" },
      { value: "亡佚", label: "亡佚" },
    ],
    dynasty: [
      { value: "先秦", label: "先秦" },
      { value: "秦", label: "秦" },
      { value: "漢", label: "漢" },
      { value: "三國", label: "三國" },
      { value: "晉", label: "晉" },
      { value: "南北朝", label: "南北朝" },
      { value: "隋", label: "隋" },
      { value: "唐", label: "唐" },
      { value: "五代十國", label: "五代十國" },
      { value: "宋", label: "宋" },
      { value: "元", label: "元" },
      { value: "明", label: "明" },
      { value: "清", label: "清" },
      { value: "民國", label: "民國" },
      { value: "近現代", label: "近現代" },
      { value: "當代", label: "當代" },
    ],
    doc_type: [
      { value: "類書", label: "類書" },
      { value: "引書", label: "引書" },
    ],
  };

  // 渲染文獻表單
  const renderLiteratureForm = () => (
    <Form layout="vertical">
      <div className="form-section">
        <Title level={5}>基本信息</Title>
        <Row gutter={24}>
          <Col span={8}>
            <Form.Item label="文獻標題" required>
              <Input
                name="doc_title"
                value={formData.doc_title}
                onChange={handleInputChange}
                placeholder="請輸入文獻標題"
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="具體類別" required>
              <Select
                name="doc_specific_category"
                value={formData.doc_specific_category}
                onChange={(value) =>
                  handleInputChange({
                    target: { name: "doc_specific_category", value },
                  })
                }
                placeholder="請選擇具體類別"
                options={enumOptions.doc_specific_category}
                allowClear
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="文獻類型" required>
              <Select
                name="doc_type"
                value={formData.doc_type}
                onChange={(value) =>
                  handleInputChange({ target: { name: "doc_type", value } })
                }
                placeholder="請選擇文獻類型"
                options={enumOptions.doc_type}
                allowClear
              />
            </Form.Item>
          </Col>
        </Row>
      </div>

      <div className="form-section">
        <Title level={5}>時間信息</Title>
        <Row gutter={24}>
          <Col span={8}>
            <Form.Item label="朝代">
              <Select
                name="dynasty"
                value={formData.dynasty}
                onChange={(value) =>
                  handleInputChange({ target: { name: "dynasty", value } })
                }
                placeholder="請選擇朝代"
                options={enumOptions.dynasty}
                allowClear
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="編纂時間">
              <Input
                name="compilation_time"
                value={formData.compilation_time}
                onChange={handleInputChange}
                placeholder="請輸入編纂時間"
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="印刷時間">
              <Input
                name="printing_time"
                value={formData.printing_time}
                onChange={handleInputChange}
                placeholder="請輸入印刷時間"
              />
            </Form.Item>
          </Col>
        </Row>
      </div>

      <div className="form-section">
        <Title level={5}>其他信息</Title>
        <Row gutter={24}>
          <Col span={8}>
            <Form.Item label="主題">
              <Input
                name="doc_theme"
                value={formData.doc_theme}
                onChange={handleInputChange}
                placeholder="請輸入主題"
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="完整性">
              <Select
                name="completeness"
                value={formData.completeness}
                onChange={(value) =>
                  handleInputChange({ target: { name: "completeness", value } })
                }
                placeholder="請選擇完整性"
                options={enumOptions.completeness}
                allowClear
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="來源">
              <Input
                name="source"
                value={formData.source}
                onChange={handleInputChange}
                placeholder="請輸入來源"
              />
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={24}>
          <Col span={8}>
            <Form.Item label="編纂體例">
              <Select
                name="doc_style"
                value={formData.doc_style}
                onChange={(value) =>
                  handleInputChange({ target: { name: "doc_style", value } })
                }
                placeholder="請選擇編纂體例"
                options={enumOptions.doc_style}
                allowClear
              />
            </Form.Item>
          </Col>
        </Row>
      </div>
    </Form>
  );

  // 渲染編纂者表單
  const renderAuthorForm = () => (
    <Form layout="vertical">
      <Row gutter={24}>
        <Col span={8}>
          <Form.Item label="作者ID" required>
            <Input
              name="author_id"
              value={formData.author_id}
              onChange={handleInputChange}
              disabled={true}
              placeholder="自動生成"
            />
          </Form.Item>
        </Col>
        <Col span={8}>
          <Form.Item label="作者姓名" required>
            <Input
              name="author_name"
              value={formData.author_name}
              onChange={handleInputChange}
            />
          </Form.Item>
        </Col>
        <Col span={8}>
          <Form.Item label="作者機構">
            <Input
              name="author_org"
              value={formData.author_org}
              onChange={handleInputChange}
            />
          </Form.Item>
        </Col>
      </Row>
    </Form>
  );

  // 渲染文獻-編纂者表單
  const renderLiteratureAuthorForm = () => (
    <Form layout="vertical">
      <Row gutter={24}>
        <Col span={8}>
          <Form.Item label="關係ID" required>
            <Input
              name="da_id"
              value={formData.da_id}
              onChange={handleInputChange}
              disabled={true}
              placeholder="自動生成"
            />
          </Form.Item>
        </Col>
        <Col span={8}>
          <Form.Item label="文獻ID" required>
            <Input
              name="doc_id_relation"
              value={formData.doc_id_relation}
              onChange={handleInputChange}
            />
          </Form.Item>
        </Col>
        <Col span={8}>
          <Form.Item label="作者ID" required>
            <Input
              name="author_id_relation"
              value={formData.author_id_relation}
              onChange={handleInputChange}
            />
          </Form.Item>
        </Col>
      </Row>
      <Row gutter={24}>
        <Col span={24}>
          <Form.Item label="角色">
            <Select
              name="role"
              value={formData.role}
              onChange={(value) =>
                handleInputChange({ target: { name: "role", value } })
              }
              placeholder="請選擇角色"
              options={[
                { value: "作者", label: "作者" },
                { value: "編纂者", label: "編纂者" },
                { value: "校勘者", label: "校勘者" },
                { value: "註釋者", label: "註釋者" },
                { value: "其他", label: "其他" },
              ]}
              allowClear
            />
          </Form.Item>
        </Col>
      </Row>
    </Form>
  );

  // 渲染標題表單
  const renderTitleForm = () => (
    <Form layout="vertical">
      <div className="form-section">
        <Title level={5}>標題信息</Title>
        <Row gutter={24}>
          <Col span={8}>
            <Form.Item label="文獻ID" required>
              <Input
                name="doc_id_title"
                value={formData.doc_id_title}
                onChange={handleInputChange}
                placeholder="請輸入文獻ID"
                type="number"
                min={1}
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="標題名稱" required>
              <Input
                name="title_name"
                value={formData.title_name}
                onChange={handleInputChange}
                placeholder="請輸入標題名稱"
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="標題級別" required>
              <Select
                name="title_level"
                value={formData.title_level}
                onChange={(value) =>
                  handleInputChange({ target: { name: "title_level", value } })
                }
                placeholder="請選擇級別"
                options={[
                  { value: "h1", label: "一級標題" },
                  { value: "h2", label: "二級標題" },
                  { value: "h3", label: "三級標題" },
                  { value: "h4", label: "四級標題" },
                ]}
                allowClear
              />
            </Form.Item>
          </Col>
        </Row>
      </div>

      <div className="form-section">
        <Title level={5}>層級關係</Title>
        <Row gutter={24}>
          <Col span={12}>
            <Form.Item label="標題順序" required>
              <Input
                name="title_order"
                value={formData.title_order}
                onChange={handleInputChange}
                placeholder="請輸入標題順序"
                type="number"
                min={1}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item label="父標題ID">
              <Input
                name="parent_id"
                value={formData.parent_id}
                onChange={handleInputChange}
                placeholder="請輸入父標題ID"
                type="number"
                min={1}
              />
            </Form.Item>
          </Col>
        </Row>
      </div>

      <div className="form-section">
        <Title level={5}>層級預覽</Title>
        <div className="title-hierarchy-preview">
          {formData.title_level && (
            <div className={`hierarchy-level level-${formData.title_level}`}>
              <div className="level-indicator">級別 {formData.title_level}</div>
              <div className="title-name">
                {formData.title_name || "標題名稱"}
              </div>
            </div>
          )}
        </div>
      </div>
    </Form>
  );

  // 渲染全文表單
  const renderFulltextForm = () => (
    <Form layout="vertical">
      <div className="form-section">
        <Title level={5}>上傳全文</Title>
        <div className="upload-section">
          <Row gutter={24}>
            <Col span={24}>
              <div className="upload-tips">
                <p>上傳全文前，請確保：</p>
                <ul>
                  <li>已添加文獻基本信息</li>
                  <li>已添加標題結構</li>
                  <li>已獲取標題ID</li>
                </ul>
              </div>
            </Col>
          </Row>

          <Row gutter={24}>
            <Col span={12}>
              <Form.Item label="選擇文件">
                <input
                  type="file"
                  accept=".txt"
                  onChange={handleFileChange}
                  style={{ width: "100%" }}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <div style={{ marginTop: "29px" }}>
                {formData.selectedFile && (
                  <div>
                    <span>已選擇文件: </span>
                    <strong>{formData.selectedFile.name}</strong>
                    <span>
                      {" "}
                      ({Math.round(formData.selectedFile.size / 1024)} KB)
                    </span>
                  </div>
                )}
              </div>
            </Col>
          </Row>

          {formData.fileContent && (
            <Row gutter={24}>
              <Col span={24}>
                <Form.Item label="文件預覽(前200個字符)">
                  <div className="file-preview">
                    {formData.fileContent.slice(0, 200)}
                    {formData.fileContent.length > 200 && "..."}
                  </div>
                </Form.Item>
              </Col>
            </Row>
          )}
        </div>
      </div>
    </Form>
  );

  // 渲染頁碼錶單
  const renderPageForm = () => (
    <Form layout="vertical">
      <div
        className="page-form-note"
        style={{
          marginBottom: "16px",
          backgroundColor: "#fff2f0",
          padding: "12px 16px",
          border: "1px solid #ffccc7",
          borderRadius: "4px",
        }}
      >
        <h4 style={{ color: "#ff4d4f", marginBottom: "8px" }}>重要說明</h4>
        <p>
          頁碼標註頁面<strong>沒有"插入功能"</strong>，只有修改功能。
        </p>
        <p>頁碼數據通過全文上傳功能自動生成，您只能修改已有的頁碼數據。</p>
        <p>請在下方輸入ID並點擊"加載內容"按鈕加載要修改的頁碼數據。</p>
      </div>

      <Row gutter={24}>
        <Col span={8}>
          <Form.Item label="頁碼ID" required>
            <Input
              name="page_id"
              value={formData.page_id}
              onChange={handleInputChange}
              disabled={true}
              placeholder="自動生成"
            />
          </Form.Item>
        </Col>
        <Col span={8}>
          <Form.Item label="頁面圖片">
            <Input
              name="page_image"
              value={formData.page_image}
              onChange={handleInputChange}
              placeholder="圖片URL"
            />
          </Form.Item>
        </Col>
        <Col span={8}>
          <Form.Item label="標題ID">
            <Input
              name="title_id_page"
              value={formData.title_id_page}
              onChange={handleInputChange}
            />
          </Form.Item>
        </Col>
      </Row>

      <Row gutter={24}>
        <Col span={8}>
          <Form.Item label="文獻ID" required>
            <Input
              name="doc_id_page"
              value={formData.doc_id_page}
              onChange={handleInputChange}
            />
          </Form.Item>
        </Col>
        <Col span={16}>
          <Form.Item label="全文ID列表" required>
            <Input
              name="full_text_id_list"
              value={formData.full_text_id_list}
              onChange={handleInputChange}
              placeholder="多個ID用逗號分隔"
            />
          </Form.Item>
        </Col>
      </Row>

      <Row gutter={24}>
        <Col span={12}>
          <Form.Item label="頁碼" required>
            <Input
              name="page_number"
              value={formData.page_number}
              onChange={handleInputChange}
            />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item label="頁面類型" required>
            <Input
              name="page_type"
              value={formData.page_type}
              onChange={handleInputChange}
            />
          </Form.Item>
        </Col>
      </Row>
    </Form>
  );

  // 根據當前標籤渲染相應的表單
  const renderFormByTab = () => {
    switch (activeTab) {
      case "literature":
        return renderLiteratureForm();
      case "author":
        return renderAuthorForm();
      case "literature_author":
        return renderLiteratureAuthorForm();
      case "title":
        return renderTitleForm();
      case "fulltext":
        return renderFulltextForm();
      case "page":
        return renderPageForm();
      default:
        return renderLiteratureForm();
    }
  };

  return (
    <div className="data-annotation">
      <div className="manager-header">
        <Title level={2}>數據標註</Title>
      </div>

      <Tabs activeKey={activeTab} onChange={setActiveTab}>
        <TabPane tab="文獻" key="literature" />
        <TabPane tab="編纂者" key="author" />
        <TabPane tab="文獻-編纂者" key="literature_author" />
        <TabPane tab="標題" key="title" />
        <TabPane tab="全文" key="fulltext" />
        <TabPane tab="頁碼" key="page" />
      </Tabs>

      <Row gutter={24}>
        <Col span={8}>
          <div className="search-section">
            <Title level={4}>查詢</Title>
            <TextArea
              rows={4}
              value={sqlQuery}
              onChange={(e) => setSqlQuery(e.target.value)}
              placeholder="輸入SQL查詢語句"
            />
            <Button type="primary" onClick={executeQuery}>
              查詢
            </Button>

            {queryResults.length > 0 && (
              <div style={{ marginTop: "16px" }}>
                <Table
                  dataSource={queryResults}
                  columns={queryColumns}
                  rowKey={(record) =>
                    record.id ||
                    record.doc_id ||
                    record.author_id ||
                    record.title_id ||
                    record.fulltext_id ||
                    record.page_id ||
                    record.da_id
                  }
                  scroll={{ x: true }}
                  pagination={{ pageSize: 5 }}
                  size="small"
                />
              </div>
            )}
          </div>
        </Col>

        <Col span={16}>
          <div className="base-manager">
            <Title level={4}>數據管理</Title>
            {renderFormByTab()}

            {activeTab !== "page" && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  marginTop: "16px",
                }}
              >
                <Button
                  type="primary"
                  onClick={handleSubmit}
                  style={{ marginRight: "8px" }}
                >
                  {editMode ? "修改" : "插入"}
                </Button>
                <Button onClick={resetForm}>重置</Button>
              </div>
            )}
            {activeTab === "page" && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  marginTop: "16px",
                }}
              >
                <Button
                  type="primary"
                  onClick={updateData}
                  disabled={!editMode}
                  style={{ marginRight: "8px" }}
                >
                  修改
                </Button>
                <Button onClick={resetForm}>重置</Button>
              </div>
            )}
          </div>

          <Divider />

          <div style={{ display: "flex", marginTop: "16px" }}>
            <Input
              placeholder="輸入ID"
              value={currentId}
              onChange={(e) => setCurrentId(e.target.value)}
              style={{ width: "200px", marginRight: "8px" }}
            />
            <Button
              type="primary"
              onClick={loadDataForEdit}
              style={{ marginRight: "8px" }}
            >
              加載內容
            </Button>
            {activeTab !== "page" && activeTab !== "fulltext" && (
              <Button type="primary" onClick={updateData} disabled={!editMode}>
                修改
              </Button>
            )}
            {activeTab === "page" && (
              <Button type="primary" onClick={updateData} disabled={!editMode}>
                修改
              </Button>
            )}
            {activeTab !== "page" && (
              <Button
                type="primary"
                style={{ marginLeft: "auto" }}
                onClick={handleSubmit}
                disabled={activeTab === "fulltext" && fileProcessing}
              >
                提交
              </Button>
            )}
          </div>
        </Col>
      </Row>
    </div>
  );
}

export default DataAnnotation;

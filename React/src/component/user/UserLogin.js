import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;

function UserLogin() {
  return (
    <>
      <div className="user-login-section">
        <UserLoginSection />
      </div>
    </>
  );
}

export function UserLoginSection({ onSuccess }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const handleLogin = async () => {
    try {
      const formData = new FormData();
      formData.append("email", email);
      formData.append("password", password);

      const response = await fetch(`${API_BASE_URL}/user/sign_in/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();
      if (data.signed) {
        localStorage.setItem("isLoggedIn", "true");
        localStorage.setItem("userInfo", JSON.stringify(data.user_info)); // 存儲用戶信息
        setSuccessMessage("登錄成功");
        setTimeout(() => {
          if (onSuccess) onSuccess();
        }, 1000);
        navigate("/"); // 登錄成功後跳轉到首頁
      } else {
        setError(data.message); // 顯示錯誤信息
      }
    } catch (err) {
      console.error("登錄請求失敗", err); // 輸出錯誤對象到控制檯
      setError("登錄請求失敗，請檢查網絡連接");
    }
  };

  const groupStyle = {
    display: "flex",
    flexDirection: "column",
    marginBottom: "22px",
  };
  const labelStyle = {
    fontSize: "14px",
    color: "#7a5c4a",
    marginBottom: "6px",
    fontWeight: 500,
    letterSpacing: "0.5px",
    textAlign: "left",
  };
  const inputStyle = {
    fontSize: "16px",
    padding: "10px 12px",
    border: "1.5px solid white",
    borderRadius: "6px",
    outline: "none",
    background: "#f4f4f5",
    color: "#4a2c1a",
    transition: "border 0.2s, box-shadow 0.2s",
  };
  const buttonStyle = {
    width: "100%",
    padding: "5px 0",
    background: "linear-gradient(90deg, #a25747 60%, #a64021 100%)",
    color: "#fff",
    fontSize: "18px",
    fontWeight: "bold",
    border: "none",
    borderRadius: "6px",
    cursor: "pointer",
    marginTop: "10px",
    boxShadow: "0 2px 8px rgba(162, 87, 71, 0.08)",
    transition: "background 0.2s, transform 0.1s",
  };
  const errorStyle = {
    color: "#d9534f",
    background: "#fbeaea",
    borderRadius: "4px",
    padding: "6px 10px",
    marginTop: "-10px",
    marginBottom: "10px",
    fontSize: "14px",
    letterSpacing: "0.5px",
  };
  const successStyle = {
    color: "#2e7d32",
    background: "#e8f5e9",
    borderRadius: "4px",
    padding: "6px 10px",
    marginTop: "-10px",
    marginBottom: "10px",
    fontSize: "14px",
    letterSpacing: "0.5px",
    textAlign: "center",
    fontWeight: 600,
  };

  return (
    <div>
      {successMessage && <div style={successStyle}>{successMessage}</div>}
      <div style={groupStyle}>
        <label htmlFor="email" style={labelStyle}>
          用戶名
        </label>
        <input
          type="email"
          id="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="請輸入郵箱"
          required
          style={inputStyle}
        />
      </div>
      <div style={groupStyle}>
        <label htmlFor="password" style={labelStyle}>
          密碼
        </label>
        <input
          type="password"
          id="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="請輸入密碼"
          required
          style={inputStyle}
        />
      </div>
      {error && <div style={errorStyle}>{error}</div>}
      <button style={buttonStyle} onClick={handleLogin}>
        登錄
      </button>
    </div>
  );
}

export default UserLogin;

import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;

function UserRegister() {
  return (
    <>
      <div className="user-login-section">
        <UserRegisterSection />
      </div>
    </>
  );
}

export function UserRegisterSection() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [error, setError] = useState("");

  const handleRegister = async () => {
    if (password !== password2) {
      setError("兩次密碼輸入不一致");
      return;
    }

    try {
      const formData = new FormData();
      formData.append("username", username);
      formData.append("email", email);
      formData.append("password", password);
      formData.append("password2", password2);

      const response = await fetch(`${API_BASE_URL}/user/sign_up/`, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();
      if (data.suceess) {
        navigate("/UserLogin"); // 註冊成功後跳轉到登錄頁面
      } else {
        setError(data.message); // 顯示錯誤信息
      }
    } catch (err) {
      console.error(err);
      setError("註冊請求失敗，請檢查網絡連接");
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

  return (
    <div>
      <div style={groupStyle}>
        <label htmlFor="username" style={labelStyle}>
          用戶名
        </label>
        <input
          type="text"
          id="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="請輸入用戶名"
          required
          style={inputStyle}
        />
      </div>
      <div style={groupStyle}>
        <label htmlFor="email" style={labelStyle}>
          郵箱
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
      <div style={groupStyle}>
        <label htmlFor="password2" style={labelStyle}>
          確認密碼
        </label>
        <input
          type="password"
          id="password2"
          value={password2}
          onChange={(e) => setPassword2(e.target.value)}
          placeholder="請再次輸入密碼"
          required
          style={inputStyle}
        />
      </div>
      {error && <div style={errorStyle}>{error}</div>}
      <button style={buttonStyle} onClick={handleRegister}>
        註冊
      </button>
    </div>
  );
}

export default UserRegister;

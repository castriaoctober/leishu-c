import React, { useState } from "react";
import { useNavigate } from "react-router";
import "./FindPassword.css";

export default function FindPassword() {
  return (
    <>
      <div className="find-password-container">
        <InputEmail />
      </div>
    </>
  );
}

function InputEmail() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [isCodeSent, setIsCodeSent] = useState(false);
  const [message, setMessage] = useState("");
  const navigate = useNavigate();

  // 模擬發送驗證碼
  const handleSendCode = () => {
    if (!email) {
      setMessage("請輸入郵箱地址");
      return;
    }
    setMessage("驗證碼已發送，請到郵箱中查看");
    setIsCodeSent(true);
  };

  //模擬重置密碼
  //TODO:未進行檢驗功能的接入
  const handleResetPassword = () => {
    if (!code || !newPassword) {
      setMessage("請輸入驗證碼和新密碼");
      return;
    }
    setMessage("密碼重置成功，正在跳轉到登錄頁面...");
    setTimeout(() => {
      navigate("/UserLogin"); // 跳轉到 UserLogin 頁面
    }, 2000);
  };

  return (
    <>
      <div className="find-password-box">

        {/* 輸入郵箱併發送驗證碼 */}
        <div className="input-group">
          <label htmlFor="email">郵箱地址</label>
          <input
            type="email"
            id="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="請輸入您的郵箱"
          />
        </div>
        <button className="button2" onClick={handleSendCode}>
          發送驗證碼
        </button>

        {/* 輸入驗證碼和新密碼 */}
        {isCodeSent && (
          <>
            <div className="input-group">
              <label htmlFor="code">驗證碼</label>
              <input
                type="text"
                id="code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="請輸入驗證碼"
              />
            </div>
            <div className="input-group">
              <label htmlFor="newPassword">新密碼</label>
              <input
                type="password"
                id="newPassword"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="請輸入新密碼"
              />
            </div>
            <button className="button2" onClick={handleResetPassword}>
              重置密碼
            </button>
          </>
        )}

        {/* 消息提示 */}
        {message && <div className="message">{message}</div>}
      </div>
    </>
  );
}

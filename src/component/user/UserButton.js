import React from "react";
import { useNavigate } from "react-router-dom";
import { UserOutlined } from "@ant-design/icons";
import styled from "styled-components";
import { UserLoginSection } from "./UserLogin";
import { UserRegisterSection } from "./UserRegister";
import { useState } from "react";

const StyledUserButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: none;
  background-color: #a25747; /* 主色調 */
  color: #f8e9e6; /* 淺色文字/圖標 */
  cursor: pointer;
  transition: all 0.3s ease;
  box-shadow: 0 2px 4px rgba(162, 87, 71, 0.3);

  &:hover {
    background-color: #8a4a3b; /* 深一點的色調 */
    color: white;
    transform: scale(1.05);
    box-shadow: 0 4px 8px rgba(162, 87, 71, 0.4);
  }

  &:active {
    transform: scale(0.98);
    background-color: #723d30; /* 更深的按壓狀態 */
  }

  &:focus {
    outline: 2px solid #d4a59a; /* 聚焦狀態 */
    outline-offset: 2px;
  }

  .anticon {
    font-size: 18px;
  }
`;

// 彈窗樣式
const ModalOverlay = styled.div`
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
`;
const ModalContent = styled.div`
  background: #fff;
  border-radius: 10px;
  padding: 12px 20px;
  min-width: 440px;
  min-height: 340px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.18);
  position: relative;
`;
const CloseButton = styled.button`
  position: absolute;
  top: 12px;
  right: 16px;
  background: none;
  border: none;
  font-size: 28px;
  color: #888;
  cursor: pointer;
`;
const TabBar = styled.div`
  display: flex;
  margin-bottom: 24px;
  border-bottom: 1px solid #eee;
`;
const Tab = styled.button`
  flex: 1;
  padding: 10px 0;
  background: none;
  border: none;
  font-size: 18px;
  color: ${(props) => (props.active ? "#66230A" : "#888")};
  border-bottom: 2px solid
    ${(props) => (props.active ? "#66230A" : "transparent")};
  cursor: pointer;
  transition: color 0.2s, border-bottom 0.2s;
`;

function UserButton() {
  const navigate = useNavigate();
  const isLoggedIn = localStorage.getItem("isLoggedIn") === "true";
  const [showModal, setShowModal] = useState(false);
  const [activeTab, setActiveTab] = useState("login");

  const handleClick = () => {
    if (isLoggedIn) {
      navigate("/UserCenter");
    } else {
      setShowModal(true);
      setActiveTab("login");
    }
  };

  const handleClose = () => setShowModal(false);

  return (
    <>
      <StyledUserButton
        onClick={handleClick}
        aria-label={isLoggedIn ? "用戶中心" : "登錄"}
      >
        <UserOutlined />
      </StyledUserButton>
      {showModal && (
        <ModalOverlay onClick={handleClose}>
          <ModalContent onClick={(e) => e.stopPropagation()}>
            <CloseButton onClick={handleClose}>&times;</CloseButton>
            <TabBar>
              <Tab
                active={activeTab === "login"}
                onClick={() => setActiveTab("login")}
              >
                登錄
              </Tab>
              <Tab
                active={activeTab === "register"}
                onClick={() => setActiveTab("register")}
              >
                註冊
              </Tab>
            </TabBar>
            {activeTab === "login" ? (
              <UserLoginSection onSuccess={handleClose} />
            ) : (
              <UserRegisterSection />
            )}
          </ModalContent>
        </ModalOverlay>
      )}
    </>
  );
}

export default UserButton;

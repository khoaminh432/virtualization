// Signin.js
import React, { useState } from "react";
import "./App.css";
import { apiFetch, apiUrl } from "./api/apiConfig";

export default function Signin({ tenTK = "admin", setTenTK, matkhau = "demo123", setMatkhau, onLogin }) {
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const busStopImageUrl = `${process.env.PUBLIC_URL}/img/Rectangle%201.png`;

  const handleLogin = async () => {
    setError("");
    if (!tenTK || !matkhau) {
      setError("Vui lòng nhập đầy đủ thông tin");
      return;
    }
    setIsLoading(true);
    // gửi POST request lên server
    try {
      const res = await apiFetch(apiUrl("signin"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tai_khoan: tenTK, matkhau })

      });
      // nhận lại response
      const data = await res.json();
      if (res.ok) {
        onLogin(data.user, data.token); // chuyển sang Success
      } else {
        setError(data.message || "Đăng nhập thất bại");
      }
    } catch (err) {
      console.error(err);
      setError("Không thể kết nối server");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-container">
      <nav className="navbar">
        <h1 className="logo">G5BUS</h1>
        <ul>
          <li>Home</li>
          <li>Buses</li>
          <li>About</li>
          <li>Contact Us</li>
        </ul>
      </nav>

      <div className="login-box">
        <div className="login-image">
          <img
            src={busStopImageUrl}
            alt="Trạm xe buýt"
            width="800"
            height="600"
            loading="eager"
            decoding="async"
          />
        </div>
        <div className="login-form">
          <h2>Đăng nhậpp</h2>
          <input
            type="text"
            placeholder="Tên tài khoản"
            value={tenTK}
            onChange={(e) => setTenTK(e.target.value)}
          />
          <input
            type="password"
            placeholder="Mật khẩu"
            value={matkhau}
            onChange={(e) => setMatkhau(e.target.value)}
          />
          <button type="button" onClick={handleLogin} disabled={isLoading}>
            {isLoading ? "Đang đăng nhập..." : "Login"}
          </button>
          {error && <p style={{ color: "red", marginTop: "10px" }}>{error}</p>}
        </div>
      </div>
    </div>
  );
}
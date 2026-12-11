import React, { useEffect, useState } from "react";
import axios from "axios";
import Signin from "./Signin";
import DriverSuccess from "./DriverSuccess";
import ParentSuccess from "./ParentSuccess";
import Admin from "./Admin";
import { apiUrl, setAuthToken } from "./api/apiConfig";

function App() {
  const [user, setUser] = useState(null); // lưu object user
  const [tenTK, setTenTK] = useState("admin"); // username
  const [matkhau, setMatkhau] = useState("demo123"); // password
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    let active = true;
    axios.get(apiUrl("me"))
      .then(response => {
        if (active) setUser(response.data.user);
      })
      .catch(error => {
        if (error.response?.status !== 401) {
          console.error("Không thể khôi phục phiên đăng nhập:", error);
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => { active = false; };
  }, []);

  // Sau khi login thành công
  const handleLogin = (userObj, token) => {
    setAuthToken(token);
    setUser(userObj);
  };

  // Sau khi đăng xuất
  const handleLogout = async () => {
    try {
      await axios.post(apiUrl("signout"));
    } catch (error) {
      console.error("Không thể kết thúc phiên đăng nhập:", error);
    } finally {
      setAuthToken(null);
      setUser(null);
      setTenTK("");
      setMatkhau("");
    }
  };

  return (
    <div className="App">
      {authLoading ? (
        <div role="status" style={{ padding: 24, textAlign: "center" }}>Đang kiểm tra phiên đăng nhập...</div>
      ) : !user ? (
        <Signin
          tenTK={tenTK}
          setTenTK={setTenTK}
          matkhau={matkhau}
          setMatkhau={setMatkhau}
          onLogin={handleLogin}
        />
      ) : user.role === "admin" ? (
        <Admin user={user} onLogout={handleLogout} />
      ) : user.role === "driver" ? (
        <DriverSuccess user={user} onLogout={handleLogout} />
      ) : (
        <ParentSuccess user={user} onLogout={handleLogout} />
      )}
    </div>
  );
}

export default App;

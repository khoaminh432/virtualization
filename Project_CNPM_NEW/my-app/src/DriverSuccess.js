import React, { useEffect, useState } from "react";
import { apiFetch, apiUrl } from "./api/apiConfig";

const dateLabel = value => value
  ? new Date(value).toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" })
  : "Chưa có lịch";

export default function DriverSuccess({ user, onLogout }) {
  const [dashboard, setDashboard] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiFetch(apiUrl("drivers/dashboard"))
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.message || "Không thể tải lịch làm việc");
        if (active) setDashboard(body);
      })
      .catch(loadError => {
        if (active) setError(loadError.message);
      });
    return () => { active = false; };
  }, []);

  return (
    <main style={{ minHeight: "100vh", padding: "32px clamp(18px, 5vw, 64px)", background: "#f3f6fb", color: "#172033" }}>
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <div><strong style={{ color: "#2563eb", fontSize: 22 }}>G5BUS</strong><p style={{ margin: "5px 0", color: "#667085" }}>Cổng tài xế</p></div>
        <button type="button" onClick={onLogout} style={buttonStyle}>Đăng xuất</button>
      </header>
      <section style={{ maxWidth: 1050, margin: "42px auto" }}>
        <h1>Xin chào, {dashboard?.driver?.name || user.username}</h1>
        <p>Vai trò: Tài xế · Theo dõi lịch và tuyến xe được phân công.</p>
        {error && <p role="alert" style={{ color: "#b42318" }}>{error}</p>}
        {!dashboard && !error && <p>Đang tải lịch làm việc...</p>}
        {dashboard && !dashboard.driver && (
          <div style={cardStyle}>Tài khoản chưa được liên kết với hồ sơ tài xế. Vui lòng liên hệ quản trị viên.</div>
        )}
        {dashboard?.driver && (
          <>
            <section style={cardStyle}>
              <h2 style={{ marginTop: 0 }}>Hồ sơ tài xế</h2>
              <p>Mã tài xế: <strong>{dashboard.driver.driver_id}</strong></p>
              <p>Điện thoại: <strong>{dashboard.driver.phone || "Chưa cập nhật"}</strong></p>
              <p>Hạng bằng: <strong>{dashboard.driver.license_class || "Chưa cập nhật"}</strong></p>
              <p>Trạng thái: <strong>{dashboard.driver.status || "Chưa cập nhật"}</strong></p>
            </section>
            <h2 style={{ marginTop: 28 }}>Lịch chạy sắp tới</h2>
            {dashboard.schedules.length ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
                {dashboard.schedules.map(schedule => (
                  <article key={schedule.schedule_id} style={cardStyle}>
                    <strong>{dateLabel(schedule.schedule_date)}</strong>
                    <p>{schedule.start_time || "--:--"} – {schedule.end_time || "--:--"}</p>
                    <p>Tuyến: <strong>{schedule.route_name || schedule.route_id || "Chưa phân công"}</strong></p>
                    <p>Xe: <strong>{schedule.license_plate || schedule.bus_id || "Chưa phân công"}</strong></p>
                    <p>{schedule.start_point || "Chưa có điểm đi"} → {schedule.end_point || "Chưa có điểm đến"}</p>
                  </article>
                ))}
              </div>
            ) : <div style={cardStyle}>Hiện chưa có lịch chạy sắp tới.</div>}
          </>
        )}
      </section>
    </main>
  );
}

const cardStyle = { background: "#fff", border: "1px solid #e1e7f0", borderRadius: 12, padding: 20, boxShadow: "0 6px 20px #18284a0a" };
const buttonStyle = { padding: "10px 15px", color: "#fff", background: "#dc2626", border: 0, borderRadius: 7, cursor: "pointer" };

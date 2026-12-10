import React, { useCallback, useEffect, useMemo, useState } from 'react';
import TrackingMap from './components/MapTracking/TrackingMap';
import { apiFetch, apiUrl } from './api/apiConfig';
import './ParentSuccess.css';

const initials = name => (name || 'PH').split(' ').filter(Boolean).slice(-2).map(part => part[0]).join('').toUpperCase();
const time = value => {
  if (!value) return '--:--';
  if (/^\d{2}:\d{2}(:\d{2})?$/.test(String(value))) return String(value).slice(0, 5);
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '--:--' : parsed.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
};
const dateTime = value => value ? new Date(value).toLocaleString('vi-VN', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
}) : 'Chưa cập nhật';

function pickupLabel(student) {
  if (student.dropoff_time) return { text: 'Đã trả học sinh', tone: 'success' };
  if (student.pickup_time) return { text: 'Đang trên xe', tone: 'active' };
  if (student.route?.departure_status === 'Đã xuất phát') return { text: 'Xe đang di chuyển', tone: 'active' };
  return { text: 'Chờ đón', tone: 'waiting' };
}

export default function ParentSuccess({ user, onLogout }) {
  const [dashboard, setDashboard] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [stops, setStops] = useState([]);
  const [buses, setBuses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    else setRefreshing(true);
    setError('');
    try {
      const query = new URLSearchParams();
      if (user.linked_id) query.set('parentId', user.linked_id);
      else query.set('userId', user.id);
      const response = await apiFetch(apiUrl(`parents/dashboard?${query}`));
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || 'Không thể tải dữ liệu phụ huynh');
      setDashboard(body);
      setSelectedId(current => body.students.some(student => student.student_id === current)
        ? current : (body.students[0]?.student_id || ''));
      setLastUpdated(new Date());
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user.id, user.linked_id]);

  useEffect(() => {
    loadDashboard();
    const timer = setInterval(() => loadDashboard(true), 20000);
    return () => clearInterval(timer);
  }, [loadDashboard]);

  const selectedStudent = useMemo(
    () => dashboard?.students.find(student => student.student_id === selectedId) || null,
    [dashboard, selectedId]
  );
  const route = selectedStudent?.route;

  useEffect(() => {
    if (!route?.route_id) {
      setStops([]);
      setBuses([]);
      return undefined;
    }
    let active = true;
    const loadTracking = async () => {
      try {
        const [stopsResponse, trackingResponse] = await Promise.all([
          apiFetch(apiUrl(`routes/${encodeURIComponent(route.route_id)}/stops`)),
          apiFetch(apiUrl(`vehicle/tracking?route_id=${encodeURIComponent(route.route_id)}`)),
        ]);
        const [stopData, busData] = await Promise.all([stopsResponse.json(), trackingResponse.json()]);
        if (!stopsResponse.ok) throw new Error(stopData.message || 'Không thể tải điểm dừng');
        if (!trackingResponse.ok) throw new Error(busData.message || 'Không thể tải vị trí xe');
        if (active) {
          setStops(Array.isArray(stopData) ? stopData : []);
          setBuses(Array.isArray(busData) ? busData : []);
        }
      } catch (trackingError) {
        if (active) console.error('Không thể cập nhật vị trí xe:', trackingError);
      }
    };
    loadTracking();
    const timer = setInterval(loadTracking, 10000);
    return () => { active = false; clearInterval(timer); };
  }, [route?.route_id]);

  const mapPoints = stops.filter(stop => stop.latitude != null && stop.longitude != null).map(stop => ({
    lat: Number(stop.latitude),
    lng: Number(stop.longitude),
    label: stop.stop_name || 'Điểm dừng',
    address: stop.address,
  })).filter(point => Number.isFinite(point.lat) && Number.isFinite(point.lng));
  const status = selectedStudent ? pickupLabel(selectedStudent) : null;
  const liveBus = buses.find(bus => bus.bus_id === route?.bus_id) || buses[0];

  if (loading) return <div className="parent-loading"><span className="parent-spinner" />Đang tải thông tin học sinh...</div>;

  return (
    <div className="parent-app">
      <header className="parent-topbar">
        <a className="parent-brand" href="#overview" aria-label="G5BUS trang chủ">
          <span className="parent-brand-mark">G5</span>
          <span><strong>G5BUS</strong><small>Cổng phụ huynh</small></span>
        </a>
        <div className="parent-profile">
          <div className="parent-avatar">{initials(dashboard?.parent.name || user.username)}</div>
          <div><strong>{dashboard?.parent.name || user.username}</strong><span>Phụ huynh</span></div>
          <button type="button" className="parent-logout" onClick={onLogout} aria-label="Đăng xuất">Đăng xuất</button>
        </div>
      </header>

      <main className="parent-main" id="overview">
        <section className="parent-welcome">
          <div>
            <p className="parent-eyebrow">THEO DÕI HÀNH TRÌNH</p>
            <h1>Xin chào, {dashboard?.parent.name?.split(' ').slice(-1)[0] || 'quý phụ huynh'}!</h1>
            <p>Thông tin mới nhất về chuyến đi và điểm danh của học sinh.</p>
          </div>
          <button type="button" className="parent-refresh" onClick={() => loadDashboard(true)} disabled={refreshing}>
            <span aria-hidden="true">↻</span>{refreshing ? 'Đang cập nhật' : 'Cập nhật'}
          </button>
        </section>

        {error && <div className="parent-alert" role="alert">{error}<button type="button" onClick={() => loadDashboard()}>Thử lại</button></div>}

        {!error && dashboard?.students.length > 0 && selectedStudent ? (
          <>
            <section className="parent-student-picker" aria-label="Chọn học sinh">
              {dashboard.students.map(student => (
                <button key={student.student_id} type="button"
                  className={student.student_id === selectedId ? 'selected' : ''}
                  onClick={() => setSelectedId(student.student_id)}>
                  <span className="student-avatar">{initials(student.name)}</span>
                  <span><strong>{student.name}</strong><small>{student.class_name || 'Chưa có lớp'} · {student.student_id}</small></span>
                  {student.student_id === selectedId && <span className="student-check" aria-hidden="true">✓</span>}
                </button>
              ))}
            </section>

            <section className="parent-grid">
              <article className="parent-card journey-card">
                <div className="parent-card-heading">
                  <div><p className="parent-section-label">HÔM NAY</p><h2>Hành trình của {selectedStudent.name}</h2></div>
                  <span className={`status-pill ${status.tone}`}><i />{status.text}</span>
                </div>

                <div className="journey-details">
                  <div><span>Tuyến xe</span><strong>{route?.route_name || 'Chưa được xếp tuyến'}</strong><small>{route?.route_id || '---'}</small></div>
                  <div><span>Xe buýt</span><strong>{route?.license_plate || 'Chưa phân công'}</strong><small>{route?.bus_id || '---'}</small></div>
                  <div><span>Tài xế</span><strong>{route?.driver_name || 'Chưa cập nhật'}</strong><small>{route?.driver_phone || 'Liên hệ nhà trường'}</small></div>
                </div>

                <div className="journey-timeline">
                  <div className="timeline-stop complete">
                    <i>1</i><div><span>Điểm đón</span><strong>{selectedStudent.pickup_stop_name || 'Chưa cập nhật'}</strong>
                      <small>{selectedStudent.pickup_address || selectedStudent.student_id}</small></div>
                    <time>{time(selectedStudent.pickup_time || route?.planned_start)}</time>
                  </div>
                  <div className="timeline-line" />
                  <div className={`timeline-stop ${selectedStudent.dropoff_time ? 'complete' : 'upcoming'}`}>
                    <i>2</i><div><span>Điểm trả</span><strong>{selectedStudent.dropoff_stop_name || 'Chưa cập nhật'}</strong>
                      <small>{selectedStudent.dropoff_address || route?.end_point || 'Nhà trường'}</small></div>
                    <time>{time(selectedStudent.dropoff_time || route?.planned_end)}</time>
                  </div>
                </div>

                <div className="journey-summary">
                  <span><b>Trường</b>{selectedStudent.school_name || 'Chưa cập nhật'}</span>
                  <span><b>Lớp</b>{selectedStudent.class_name || 'Chưa cập nhật'}</span>
                  <span><b>Cập nhật xe</b>{dateTime(liveBus?.location_time || route?.location_time)}</span>
                </div>
              </article>

              <article className="parent-card map-card">
                <div className="parent-card-heading">
                  <div><p className="parent-section-label">VỊ TRÍ TRỰC TUYẾN</p><h2>Bản đồ hành trình</h2></div>
                  <span className="live-label"><i />Live</span>
                </div>
                <div className="parent-map">
                  <TrackingMap points={mapPoints} path={mapPoints.map(point => [point.lat, point.lng])}
                    buses={liveBus ? [liveBus] : buses} selectedBusId={liveBus?.bus_id || ''} />
                </div>
                <div className="map-caption">
                  <span className="bus-location"><i />{liveBus?.vi_tri_text || (liveBus ? 'Vị trí GPS mới nhất' : 'Chưa có vị trí xe')}</span>
                  <span>Cập nhật: {lastUpdated?.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              </article>
            </section>

            <section className="parent-card notifications-card">
              <div className="parent-card-heading">
                <div><p className="parent-section-label">NHÀ TRƯỜNG</p><h2>Thông báo mới</h2></div>
                <span className="notification-count">{dashboard.notifications.filter(item => item.status === 'unread').length} chưa đọc</span>
              </div>
              {dashboard.notifications.length ? (
                <div className="notification-list">
                  {dashboard.notifications.map(notification => (
                    <article key={notification.id} className={notification.status === 'unread' ? 'unread' : ''}>
                      <span className="notification-icon" aria-hidden="true">!</span>
                      <div><h3>{notification.title}</h3><p>{notification.content}</p></div>
                      <time>{dateTime(notification.created_at)}</time>
                    </article>
                  ))}
                </div>
              ) : <div className="parent-empty-small">Hiện chưa có thông báo mới.</div>}
            </section>
          </>
        ) : !error && (
          <section className="parent-empty">
            <span>🎒</span><h2>Chưa có học sinh được liên kết</h2>
            <p>Vui lòng liên hệ nhà trường để kiểm tra thông tin tài khoản phụ huynh.</p>
          </section>
        )}
      </main>
    </div>
  );
}

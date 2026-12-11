import React, { useEffect, useMemo, useState } from 'react';
import axiosClient from '../../../api/AxiosClient';
import MapComponent from '../../../components/MapComponent';
import StopForm from '../Route_management/component/StopForm';
import './stopManagement.css';

const hasCoordinates = stop =>
  stop?.latitude != null && stop?.longitude != null &&
  Number.isFinite(Number(stop.latitude)) && Number.isFinite(Number(stop.longitude));

const routeCountOf = stop => {
  if (stop.route_count != null) return Number(stop.route_count) || 0;
  return stop.route_names ? stop.route_names.split(',').filter(Boolean).length : 0;
};

export default function StopManagementPage() {
  const [stops, setStops] = useState([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState(null);
  const [focusedStop, setFocusedStop] = useState(null);
  const [formKey, setFormKey] = useState(0);
  const [mapSelection, setMapSelection] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    axiosClient.get('/stops')
      .then(response => {
        if (response.data?.success !== true || !Array.isArray(response.data.data)) {
          throw new Error('Dữ liệu trạm không hợp lệ');
        }
        if (!active) return;
        setStops(response.data.data);
        setFocusedStop(current => {
          if (!current) return response.data.data[0] || null;
          return response.data.data.find(stop => stop.stop_id === current.stop_id) || null;
        });
      })
      .catch(err => {
        console.error('Không thể tải trạm:', err);
        if (active) setError(err.response?.data?.message || 'Không thể tải danh sách trạm.');
      })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    if (!message) return undefined;
    const timeout = window.setTimeout(() => setMessage(''), 4000);
    return () => window.clearTimeout(timeout);
  }, [message]);

  const reset = () => {
    setEditing(null);
    setMapSelection(null);
    setFormKey(value => value + 1);
  };

  const save = async stop => {
    setError('');
    const previousEditing = editing;
    if (editing) await axiosClient.put(`/stops/${encodeURIComponent(editing.stop_id)}`, stop);
    else await axiosClient.post('/stops', stop);
    setMessage(previousEditing ? 'Đã cập nhật trạm.' : 'Đã tạo trạm.');
    reset();
    setRevision(value => value + 1);
  };

  const remove = async stop => {
    const usedBy = routeCountOf(stop);
    const usageHint = usedBy ? ` Trạm hiện thuộc ${usedBy} tuyến.` : '';
    if (!window.confirm(`Xóa trạm "${stop.stop_name || stop.stop_id}"?${usageHint}`)) return;
    setError('');
    try {
      await axiosClient.delete(`/stops/${encodeURIComponent(stop.stop_id)}`);
      if (editing?.stop_id === stop.stop_id) reset();
      if (focusedStop?.stop_id === stop.stop_id) setFocusedStop(null);
      setMessage('Đã xóa trạm.');
      setRevision(value => value + 1);
    } catch (err) {
      console.error('Không thể xóa trạm:', err);
      setError(err.response?.data?.message || 'Không thể xóa trạm.');
    }
  };

  const startEditing = stop => {
    setEditing(stop);
    setFocusedStop(stop);
    setMapSelection(null);
    setMessage('');
    setError('');
    setFormKey(value => value + 1);
  };

  const refresh = () => setRevision(value => value + 1);
  const mappedCount = stops.filter(hasCoordinates).length;
  const assignedCount = stops.filter(stop => routeCountOf(stop) > 0).length;

  const filteredStops = useMemo(() => {
    const query = search.trim().toLowerCase();
    return stops.filter(stop => {
      const matchesQuery = [stop.stop_name, stop.stop_id, stop.address, stop.route_names]
        .some(value => String(value ?? '').toLowerCase().includes(query));
      const mapped = hasCoordinates(stop);
      const assigned = routeCountOf(stop) > 0;
      const matchesFilter =
        filter === 'all' ||
        (filter === 'mapped' && mapped) ||
        (filter === 'unmapped' && !mapped) ||
        (filter === 'unassigned' && !assigned) ||
        (filter === 'assigned' && assigned);
      return matchesQuery && matchesFilter;
    });
  }, [filter, search, stops]);

  return (
    <div className="stop-management">
      <section className="stop-hero">
        <div>
          <span className="stop-eyebrow">MẠNG LƯỚI VẬN HÀNH</span>
          <h1>Quản lý điểm dừng</h1>
          <p>Tập trung thông tin vị trí, kiểm tra mức độ sử dụng và cập nhật trạm trên một bản đồ duy nhất.</p>
        </div>
        <button className="stop-refresh" type="button" onClick={refresh} disabled={loading}>
          <span aria-hidden="true">↻</span> {loading ? 'Đang tải...' : 'Tải lại dữ liệu'}
        </button>
      </section>

      <section className="stop-stats" aria-label="Thống kê điểm dừng">
        <article className="stop-stat stop-stat-blue">
          <div className="stop-stat-icon" aria-hidden="true">⌖</div>
          <div><span>Tổng điểm dừng</span><strong>{stops.length}</strong><small>Trong hệ thống</small></div>
        </article>
        <article className="stop-stat stop-stat-green">
          <div className="stop-stat-icon" aria-hidden="true">✓</div>
          <div><span>Đã gắn tọa độ</span><strong>{mappedCount}</strong><small>Sẵn sàng hiển thị bản đồ</small></div>
        </article>
        <article className="stop-stat stop-stat-purple">
          <div className="stop-stat-icon" aria-hidden="true">⇄</div>
          <div><span>Đang phục vụ tuyến</span><strong>{assignedCount}</strong><small>Có liên kết vận hành</small></div>
        </article>
        <article className="stop-stat stop-stat-orange">
          <div className="stop-stat-icon" aria-hidden="true">!</div>
          <div><span>Cần kiểm tra</span><strong>{stops.length - mappedCount}</strong><small>Chưa có tọa độ</small></div>
        </article>
      </section>

      <section className="stop-workspace">
        <div className="stop-panel stop-map-panel">
          <div className="stop-panel-header">
            <div><span className="stop-panel-kicker">BẢN ĐỒ</span><h2>{focusedStop?.stop_name || 'Chọn một điểm dừng'}</h2></div>
            {focusedStop && (
              <span className={`stop-location-badge ${hasCoordinates(focusedStop) ? 'is-ready' : ''}`}>
                {hasCoordinates(focusedStop) ? 'Có tọa độ' : 'Chưa định vị'}
              </span>
            )}
          </div>
          <div className="stop-map-wrap">
            <MapComponent stops={focusedStop ? [focusedStop] : []} onMapClick={setMapSelection} />
            <div className="stop-map-hint">Nhấn vào bản đồ để lấy tọa độ cho biểu mẫu</div>
          </div>
          {focusedStop && (
            <div className="stop-map-detail">
              <div><span>Địa chỉ</span><strong>{focusedStop.address || 'Chưa cập nhật'}</strong></div>
              <div><span>Tuyến phục vụ</span><strong>{focusedStop.route_names || 'Chưa được gán'}</strong></div>
              <div><span>Tọa độ</span><strong>{hasCoordinates(focusedStop)
                ? `${Number(focusedStop.latitude).toFixed(5)}, ${Number(focusedStop.longitude).toFixed(5)}`
                : 'Chưa có'}</strong></div>
            </div>
          )}
        </div>

        <aside className="stop-panel stop-form-panel">
          <div className="stop-panel-header">
            <div>
              <span className="stop-panel-kicker">{editing ? 'CHỈNH SỬA' : 'TẠO MỚI'}</span>
              <h2>{editing ? `Sửa trạm ${editing.stop_name || editing.stop_id}` : 'Thêm điểm dừng'}</h2>
            </div>
          </div>
          <p className="stop-form-note">Nhập địa chỉ hoặc chọn trực tiếp vị trí trên bản đồ. Cả hai tọa độ phải được nhập cùng nhau.</p>
          <StopForm
            key={formKey}
            initialStop={editing}
            mapSelection={mapSelection}
            onAdd={save}
            submitLabel={editing ? 'Lưu thay đổi' : 'Thêm điểm dừng'}
          />
          {editing && <button className="stop-cancel" type="button" onClick={reset}>Hủy chỉnh sửa</button>}
        </aside>
      </section>

      <section className="stop-panel stop-list-panel">
        <div className="stop-list-heading">
          <div><span className="stop-panel-kicker">DANH MỤC</span><h2>Tất cả điểm dừng <b>{filteredStops.length}</b></h2></div>
          <div className="stop-toolbar">
            <div className="stop-search">
              <span aria-hidden="true">⌕</span>
              <input aria-label="Tìm kiếm điểm dừng" value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Tìm theo tên, mã, địa chỉ, tuyến..." />
            </div>
            <select aria-label="Lọc trạng thái điểm dừng" value={filter} onChange={event => setFilter(event.target.value)}>
              <option value="all">Tất cả trạng thái</option>
              <option value="mapped">Đã có tọa độ</option>
              <option value="unmapped">Chưa có tọa độ</option>
              <option value="assigned">Đang phục vụ tuyến</option>
              <option value="unassigned">Chưa gán tuyến</option>
            </select>
          </div>
        </div>

        {message && <div className="stop-alert stop-alert-success" role="status">{message}</div>}
        {error && <div className="stop-alert stop-alert-error" role="alert">{error}<button type="button" onClick={refresh}>Thử lại</button></div>}

        {loading ? (
          <div className="stop-state">Đang đồng bộ dữ liệu điểm dừng...</div>
        ) : filteredStops.length ? (
          <div className="stop-table-scroll">
            <table className="stop-table">
              <thead><tr><th>Điểm dừng</th><th>Vị trí</th><th>Tuyến phục vụ</th><th>Liên kết</th><th>Trạng thái</th><th aria-label="Thao tác" /></tr></thead>
              <tbody>
                {filteredStops.map(stop => {
                  const mapped = hasCoordinates(stop);
                  const routeCount = routeCountOf(stop);
                  const studentCount = Number(stop.student_count) || 0;
                  return (
                    <tr key={stop.stop_id} className={focusedStop?.stop_id === stop.stop_id ? 'is-focused' : ''}
                      onClick={() => setFocusedStop(stop)}>
                      <td>
                        <div className="stop-name-cell">
                          <span className="stop-pin" aria-hidden="true">●</span>
                          <div><strong>{stop.stop_name || 'Chưa đặt tên'}</strong><small>{stop.stop_id}</small></div>
                        </div>
                      </td>
                      <td className="stop-address">{stop.address || (mapped ? 'Có tọa độ bản đồ' : 'Chưa cập nhật địa chỉ')}</td>
                      <td>{stop.route_names || <span className="stop-muted">Chưa được gán tuyến</span>}</td>
                      <td><span className="stop-usage">{routeCount} tuyến</span>{studentCount > 0 && <span className="stop-usage">{studentCount} HS</span>}</td>
                      <td><span className={`stop-status ${mapped ? 'mapped' : 'unmapped'}`}><i />{mapped ? 'Đã định vị' : 'Thiếu tọa độ'}</span></td>
                      <td>
                        <div className="stop-actions">
                          <button type="button" onClick={event => { event.stopPropagation(); startEditing(stop); }}>Sửa</button>
                          <button className="danger" type="button" onClick={event => { event.stopPropagation(); remove(stop); }}>Xóa</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="stop-state">
            <strong>Không tìm thấy điểm dừng phù hợp</strong>
            <span>Hãy đổi từ khóa hoặc bộ lọc để xem thêm dữ liệu.</span>
          </div>
        )}
      </section>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import './stopManagement.css';
import axiosClient from '../../../api/AxiosClient';
import MapComponent from '../../../components/MapComponent';
import StopForm from '../Route_management/component/StopForm';

export default function StopManagementPage() {
  const [stops, setStops] = useState([]);
  const [search, setSearch] = useState('');
  const [routeFilter, setRouteFilter] = useState('all');
  const [editing, setEditing] = useState(null);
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
    axiosClient.get('/stops').then(response => {
      if (response.data?.success !== true || !Array.isArray(response.data.data)) throw new Error('Dữ liệu trạm không hợp lệ');
      if (active) setStops(response.data.data);
    }).catch(err => {
      console.error('Không thể tải trạm:', err);
      if (active) setError('Không thể tải danh sách trạm.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);

  const reset = () => {
    setEditing(null);
    setMapSelection(null);
    setFormKey(value => value + 1);
  };
  const save = async stop => {
    setError('');
    setMessage('');
    if (editing) await axiosClient.put(`/stops/${encodeURIComponent(editing.stop_id)}`, stop);
    else await axiosClient.post('/stops', stop);
    setMessage(editing ? 'Đã cập nhật trạm.' : 'Đã tạo trạm.');
    reset();
    setRevision(value => value + 1);
  };
  const remove = async stop => {
    const linkedRoutes = stop.route_names ? `\n\nTrạm đang phục vụ: ${stop.route_names}.` : '';
    if (!window.confirm(`Xóa trạm ${stop.stop_name || stop.stop_id}?${linkedRoutes}\n\nThao tác này chỉ thực hiện được khi trạm không còn liên kết với tuyến hoặc học sinh.`)) return;
    setError('');
    setMessage('');
    try {
      await axiosClient.delete(`/stops/${encodeURIComponent(stop.stop_id)}`);
      if (editing?.stop_id === stop.stop_id) reset();
      setMessage('Đã xóa trạm.');
      setRevision(value => value + 1);
    } catch (err) {
      console.error('Không thể xóa trạm:', err);
      setError(err.response?.data?.message || 'Không thể xóa trạm.');
    }
  };
  const withRoutes = stops.filter(stop => Boolean(stop.route_names?.trim())).length;
  const withCoordinates = stops.filter(stop =>
    Number.isFinite(Number(stop.latitude)) && Number.isFinite(Number(stop.longitude)) &&
    stop.latitude != null && stop.longitude != null
  ).length;
  const query = search.trim().toLowerCase();
  const filtered = stops.filter(stop => {
    const hasRoutes = Boolean(stop.route_names?.trim());
    const matchesRoute = routeFilter === 'all' ||
      (routeFilter === 'assigned' ? hasRoutes : !hasRoutes);
    const matchesSearch = [
      stop.stop_name, stop.stop_id, stop.address, stop.route_names,
    ].some(value => String(value ?? '').toLowerCase().includes(query));
    return matchesRoute && matchesSearch;
  });

  return (
    <main className="stop-page">
      <header className="stop-page-header">
        <div>
          <span className="stop-page-eyebrow">VẬN HÀNH · ĐIỂM ĐÓN TRẢ</span>
          <h1><i className="fas fa-map-marker-alt" aria-hidden="true" /> Quản lý trạm xe buýt</h1>
          <p>Quản lý vị trí trạm và theo dõi các tuyến đang sử dụng.</p>
        </div>
        <button className="stop-button stop-button--secondary" type="button" onClick={() => setRevision(value => value + 1)} disabled={loading}>
          <i className={`fas fa-sync-alt${loading ? ' stop-spin' : ''}`} aria-hidden="true" />
          {loading ? 'Đang tải...' : 'Làm mới dữ liệu'}
        </button>
      </header>

      {!loading && !error && (
        <section className="stop-stats" aria-label="Tổng quan trạm">
          <article className="stop-stat-card">
            <span className="stop-stat-icon stop-stat-icon--blue"><i className="fas fa-map-marked-alt" aria-hidden="true" /></span>
            <div><span>Tổng số trạm</span><strong>{stops.length}</strong></div>
          </article>
          <article className="stop-stat-card">
            <span className="stop-stat-icon stop-stat-icon--green"><i className="fas fa-route" aria-hidden="true" /></span>
            <div><span>Đang phục vụ tuyến</span><strong>{withRoutes}</strong></div>
          </article>
          <article className="stop-stat-card">
            <span className="stop-stat-icon stop-stat-icon--amber"><i className="fas fa-location-arrow" aria-hidden="true" /></span>
            <div><span>Đã có tọa độ</span><strong>{withCoordinates}</strong></div>
          </article>
        </section>
      )}

      {message && <div className="stop-notice stop-notice--success" role="status"><i className="fas fa-check-circle" aria-hidden="true" />{message}</div>}
      {error && <div className="stop-notice stop-notice--error" role="alert">{error} <button className="stop-button stop-button--secondary" type="button" onClick={() => setRevision(value => value + 1)}>Thử tải lại</button></div>}

      <section className="stop-workspace" aria-label="Thông tin trạm và bản đồ">
        <article className="stop-panel stop-editor">
          <div className="stop-panel-heading">
            <span className="stop-panel-icon"><i className={`fas ${editing ? 'fa-pen' : 'fa-plus'}`} aria-hidden="true" /></span>
            <div>
              <h2>{editing ? 'Cập nhật trạm' : 'Thêm trạm mới'}</h2>
              <p>{editing ? `Đang chỉnh sửa ${editing.stop_name || editing.stop_id}` : 'Điền thông tin và chọn vị trí chính xác trên bản đồ.'}</p>
            </div>
          </div>
          <StopForm key={formKey} initialStop={editing} mapSelection={mapSelection} onAdd={save} submitLabel={editing ? 'Lưu thay đổi' : 'Tạo trạm'} />
          {editing && <button className="stop-button stop-button--secondary stop-cancel-edit" type="button" onClick={reset}>Hủy chỉnh sửa</button>}
        </article>

        <article className="stop-panel stop-map-panel">
          <div className="stop-panel-heading">
            <span className="stop-panel-icon"><i className="fas fa-map" aria-hidden="true" /></span>
            <div><h2>Vị trí trạm</h2><p>Chọn trực tiếp trên bản đồ để điền tọa độ.</p></div>
          </div>
          <div className="stop-map">
            <MapComponent stops={editing ? [editing] : []} onMapClick={setMapSelection} />
          </div>
        </article>
      </section>

      <section className="stop-panel stop-list-panel" aria-label="Danh sách trạm xe buýt">
        <div className="stop-list-heading">
          <div>
            <h2>Danh sách trạm</h2>
            <p>{loading ? 'Đang đồng bộ dữ liệu...' : `${filtered.length} / ${stops.length} trạm`}</p>
          </div>
          <div className="stop-filters">
            <label className="stop-search">
              <i className="fas fa-search" aria-hidden="true" />
              <span className="sr-only">Tìm trạm</span>
              <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Tên, mã, địa chỉ hoặc tuyến..." />
            </label>
            <label className="stop-route-filter">
              <span className="sr-only">Lọc theo tuyến</span>
              <select value={routeFilter} onChange={event => setRouteFilter(event.target.value)}>
                <option value="all">Tất cả trạm</option>
                <option value="assigned">Đang phục vụ tuyến</option>
                <option value="unassigned">Chưa gán tuyến</option>
              </select>
            </label>
          </div>
        </div>

        {loading ? (
          <div className="stop-state" role="status"><i className="fas fa-circle-notch stop-spin" aria-hidden="true" /><span>Đang tải danh sách trạm...</span></div>
        ) : !error && filtered.length === 0 ? (
          <div className="stop-state">
            <span className="stop-state-icon"><i className="fas fa-map-signs" aria-hidden="true" /></span>
            <strong>{stops.length ? 'Không tìm thấy trạm phù hợp' : 'Chưa có trạm xe buýt'}</strong>
            <span>{stops.length ? 'Thử từ khóa khác hoặc đổi bộ lọc.' : 'Tạo trạm đầu tiên bằng biểu mẫu phía trên.'}</span>
          </div>
        ) : !error && (
          <div className="stop-table-scroll">
            <table className="stop-table">
              <thead><tr><th>Trạm</th><th>Địa chỉ / tọa độ</th><th>Tuyến phục vụ</th><th>Thao tác</th></tr></thead>
              <tbody>
                {filtered.map(stop => {
                  const hasCoordinates = stop.latitude != null && stop.longitude != null &&
                    Number.isFinite(Number(stop.latitude)) && Number.isFinite(Number(stop.longitude));
                  return (
                    <tr key={stop.stop_id}>
                      <td>
                        <div className="stop-name-cell"><span className="stop-row-icon"><i className="fas fa-map-pin" aria-hidden="true" /></span>
                          <span><strong>{stop.stop_name || stop.stop_id}</strong><small>{stop.stop_id}</small></span>
                        </div>
                      </td>
                      <td><span className="stop-address">{stop.address || 'Chưa có địa chỉ'}</span>
                        <small className={hasCoordinates ? 'stop-coordinate stop-coordinate--set' : 'stop-coordinate'}>
                          {hasCoordinates ? `${Number(stop.latitude).toFixed(5)}, ${Number(stop.longitude).toFixed(5)}` : 'Chưa có tọa độ'}
                        </small>
                      </td>
                      <td>{stop.route_names ? <span className="stop-route-badge"><i className="fas fa-route" aria-hidden="true" />{stop.route_names}</span> : <span className="stop-unassigned">Chưa gán tuyến</span>}</td>
                      <td><div className="stop-row-actions">
                        <button className="stop-icon-button" type="button" aria-label={`Sửa ${stop.stop_name || stop.stop_id}`}
                          onClick={() => { setEditing(stop); setMapSelection(null); setFormKey(value => value + 1); setMessage(''); setError(''); }}>
                          <i className="fas fa-pen" aria-hidden="true" />
                        </button>
                        <button className="stop-icon-button stop-icon-button--danger" type="button" aria-label={`Xóa ${stop.stop_name || stop.stop_id}`} onClick={() => remove(stop)}>
                          <i className="fas fa-trash-alt" aria-hidden="true" />
                        </button>
                      </div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

import './style.css';
import React, { useEffect, useMemo, useState } from 'react';
import routeAPI from '../../../api/routeAPI';
import AddRoute from './component/AddRoute';
import StyleMain from './../styleMain.module.css';
import { RouteDetail } from './component/formdetails/Detail_Route';

function RouteManagementPage() {
  const [routes, setRoutes] = useState([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    routeAPI.getAll()
      .then(response => {
        if (!Array.isArray(response.data)) throw new Error('Dữ liệu tuyến không hợp lệ');
        if (active) setRoutes(response.data);
      })
      .catch(err => {
        console.error('Không thể tải danh sách tuyến:', err);
        if (active) setError('Không thể tải danh sách tuyến. Vui lòng thử lại.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);

  const filteredRoutes = useMemo(() => {
    const query = search.trim().toLowerCase();
    return routes.filter(route =>
      (filter === 'all' || route.status === filter) &&
      [route.route_id, route.route_name, route.start_point, route.end_point]
        .some(value => String(value ?? '').toLowerCase().includes(query)));
  }, [routes, filter, search]);
  const activeCount = routes.filter(route => route.status === 'Đang hoạt động').length;
  const refresh = () => setRevision(value => value + 1);

  const handleCreate = async data => {
    await routeAPI.create(data);
    setShowAdd(false);
    refresh();
  };
  const handleUpdate = async data => {
    await routeAPI.update(detail.route_id, data);
    setDetail(null);
    refresh();
  };
  const handleDelete = async () => {
    await routeAPI.remove(detail.route_id);
    setDetail(null);
    refresh();
  };

  return (
    <div className="container-route-management">
      {!showAdd ? (
        <>
          <header>
            <div className={StyleMain.row_direction} style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h1 className={StyleMain.setTitle_h1}><i className="fas fa-route" /> Quản Lý Tuyến Xe</h1>
                <p className="description">Quản lý và theo dõi các tuyến xe hiện có một cách hiệu quả và trực quan</p>
              </div>
              <button type="button" onClick={() => setShowAdd(true)}>➕ Thêm Tuyến xe</button>
            </div>
          </header>

          {!loading && !error && (
            <div className={'dashboard-route ' + StyleMain.row_direction}>
              <div className="card"><i className="fas fa-bus" /><h3>Tổng số tuyến xe</h3><div className="number">{routes.length}</div></div>
              <div className="card"><i className="fas fa-check-circle" /><h3>Tuyến đang hoạt động</h3><div className="number">{activeCount}</div></div>
              <div className="card"><i className="fas fa-exclamation-triangle" /><h3>Tuyến không hoạt động hoặc bảo trì</h3><div className="number">{routes.length - activeCount}</div></div>
            </div>
          )}

          <div className="controls">
            <div className="search-container">
              <i className="fas fa-search" />
              <input aria-label="Tìm kiếm tuyến xe" style={{ fontSize: '1.1em' }} type="text" className="search-box"
                placeholder="Tìm kiếm tuyến xe..." value={search} onChange={event => setSearch(event.target.value)} />
            </div>
            <div className="filter-container">
              <i className="fas fa-filter" />
              <select aria-label="Trạng thái tuyến" className="filter-select" value={filter} onChange={event => setFilter(event.target.value)}>
                <option value="all">Tất cả trạng thái</option>
                <option value="Đang hoạt động">Đang hoạt động</option>
                <option value="Ngưng hoạt động">Ngưng hoạt động</option>
                <option value="Bảo trì">Bảo trì</option>
              </select>
            </div>
          </div>

          {loading && <p role="status">Đang tải danh sách tuyến...</p>}
          {error && <div role="alert">{error} <button type="button" onClick={refresh}>Tải lại</button></div>}
          {!loading && !error && (
            <div className="table-container">
              <table className="routes-table">
                <thead><tr>
                  <th>Mã tuyến</th><th>Tên tuyến</th><th>Điểm bắt đầu</th><th>Điểm kết thúc</th>
                  <th>Số học sinh</th><th>Thời gian</th><th>Trạng thái</th><th>Chi tiết</th>
                </tr></thead>
                <tbody>
                  {filteredRoutes.map(route => (
                    <tr key={route.route_id}>
                      <td><strong>{route.route_id}</strong></td>
                      <td>{route.route_name || 'Chưa có tên'}</td>
                      <td>{route.start_point || 'Chưa có'}</td>
                      <td>{route.end_point || 'Chưa có'}</td>
                      <td>{route.student_count ?? 'N/A'}</td>
                      <td>{route.planned_start || '—'} - {route.planned_end || '—'}</td>
                      <td>{route.status || 'Chưa có'}</td>
                      <td><button className="btn-detail" type="button" onClick={() => setDetail(route)}>Xem chi tiết</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!filteredRoutes.length && <p style={{ padding: 16 }}>Không tìm thấy tuyến phù hợp.</p>}
            </div>
          )}
          {detail && <RouteDetail route={detail} onClose={() => setDetail(null)} onSave={handleUpdate} onDelete={handleDelete} />}
        </>
      ) : <AddRoute onclose={() => setShowAdd(false)} onSave={handleCreate} />}
    </div>
  );
}

export default RouteManagementPage;

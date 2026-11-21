import React, { useEffect, useState } from 'react';
import './detail_route.css';
import routeAPI from '../../../../../api/routeAPI';

export function RouteDetail({ route, onSave, onDelete, onClose }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    route_name: route.route_name ?? '',
    start_point: route.start_point ?? '',
    end_point: route.end_point ?? '',
    planned_start: route.planned_start?.slice(0, 5) ?? '',
    planned_end: route.planned_end?.slice(0, 5) ?? '',
    status: route.status ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [stops, setStops] = useState([]);
  const [loadingStops, setLoadingStops] = useState(true);
  const [hasLoadedStops, setHasLoadedStops] = useState(false);
  const [stopsError, setStopsError] = useState('');
  const [revision, setRevision] = useState(0);
  const [position, setPosition] = useState('');
  const [availableStops, setAvailableStops] = useState([]);
  const [selectedStop, setSelectedStop] = useState('');
  const [addingStop, setAddingStop] = useState(false);
  const [stopMessage, setStopMessage] = useState('');
  const change = event => setForm(previous => ({ ...previous, [event.target.name]: event.target.value }));

  useEffect(() => {
    let active = true;
    setLoadingStops(true);
    setStopsError('');
    Promise.all([routeAPI.getRouteStops(route.route_id), routeAPI.getStops()])
      .then(([response, allResponse]) => {
        if (!Array.isArray(response.data) || allResponse.data?.success !== true || !Array.isArray(allResponse.data.data)) throw new Error('Dữ liệu điểm dừng không hợp lệ');
        if (active) {
          setStops(response.data);
          setAvailableStops(allResponse.data.data.filter(stop => !response.data.some(item => item.stop_id === stop.stop_id)));
          setSelectedStop('');
          setHasLoadedStops(true);
          setPosition('');
        }
      })
      .catch(err => {
        console.error('Không thể tải điểm dừng của tuyến:', err);
        if (active) setStopsError('Không thể tải điểm dừng của tuyến.');
      })
      .finally(() => { if (active) setLoadingStops(false); });
    return () => { active = false; };
  }, [route.route_id, revision]);

  const addStop = async () => {
    if (!selectedStop) {
      setStopMessage('Vui lòng chọn một trạm có sẵn.');
      return;
    }
    setAddingStop(true);
    setStopMessage('');
    try {
      await routeAPI.addRouteStop(route.route_id, {
        stop_id: selectedStop,
        position: position === '' ? stops.length + 1 : Number(position),
        expected_stop_ids: stops.map(item => item.stop_id),
      });
      setStopMessage('Đã thêm điểm dừng.');
      setRevision(value => value + 1);
    } catch (err) {
      console.error('Không thể thêm điểm dừng:', err);
      setStopMessage(err.response?.data?.message || 'Không thể thêm điểm dừng.');
    } finally {
      setAddingStop(false);
    }
  };

  const save = async event => {
    event.preventDefault();
    if (!form.route_name.trim()) {
      setError('Vui lòng nhập tên tuyến.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({
        route_name: form.route_name.trim(),
        start_point: form.start_point.trim() || null,
        end_point: form.end_point.trim() || null,
        planned_start: form.planned_start || null,
        planned_end: form.planned_end || null,
        status: form.status || null,
      });
    } catch (err) {
      console.error('Không thể cập nhật tuyến:', err);
      setError(err.response?.data?.message || 'Không thể cập nhật tuyến. Vui lòng thử lại.');
      setSaving(false);
    }
  };
  const remove = async () => {
    if (!window.confirm(`Xóa tuyến ${route.route_name || route.route_id}?`)) return;
    setSaving(true);
    setError('');
    try {
      await onDelete();
    } catch (err) {
      console.error('Không thể xóa tuyến:', err);
      setError(err.response?.data?.message || 'Không thể xóa tuyến. Vui lòng thử lại.');
      setSaving(false);
    }
  };
  const cancel = () => {
    setForm({
      route_name: route.route_name ?? '',
      start_point: route.start_point ?? '',
      end_point: route.end_point ?? '',
      planned_start: route.planned_start?.slice(0, 5) ?? '',
      planned_end: route.planned_end?.slice(0, 5) ?? '',
      status: route.status ?? '',
    });
    setError('');
    setEditing(false);
  };

  return (
    <div className="route-detail-overlay" role="dialog" aria-modal="true" aria-label="Chi tiết tuyến xe">
      <div className="route-detail-card">
        <div className="header"><h3>Chi tiết tuyến xe</h3></div>
        <form onSubmit={save}>
          <div className="form-grid">
            <div><label className="label" htmlFor="detail-route-id">Mã tuyến</label><input id="detail-route-id" className="input" value={route.route_id} disabled /></div>
            <div><label className="label" htmlFor="detail-route-name">Tên tuyến</label><input id="detail-route-name" name="route_name" className="input" value={form.route_name} onChange={change} maxLength={100} disabled={!editing || saving} required /></div>
            <div><label className="label" htmlFor="detail-start">Điểm bắt đầu</label><input id="detail-start" name="start_point" className="input" value={form.start_point} onChange={change} maxLength={1000} disabled={!editing || saving} /></div>
            <div><label className="label" htmlFor="detail-end">Điểm kết thúc</label><input id="detail-end" name="end_point" className="input" value={form.end_point} onChange={change} maxLength={1000} disabled={!editing || saving} /></div>
            <div><label className="label" htmlFor="detail-start-time">Thời gian bắt đầu</label><input id="detail-start-time" type="time" name="planned_start" className="input" value={form.planned_start} onChange={change} disabled={!editing || saving} /></div>
            <div><label className="label" htmlFor="detail-end-time">Thời gian kết thúc</label><input id="detail-end-time" type="time" name="planned_end" className="input" value={form.planned_end} onChange={change} disabled={!editing || saving} /></div>
            <div><label className="label" htmlFor="detail-count">Số học sinh theo tuyến</label><input id="detail-count" className="input" value={route.student_count ?? 'N/A'} disabled /></div>
            <div><label className="label" htmlFor="detail-status">Trạng thái</label>
              <select id="detail-status" name="status" className="input" value={form.status} onChange={change} disabled={!editing || saving}>
                <option value="">Chưa có</option><option value="Đang hoạt động">Đang hoạt động</option>
                <option value="Ngưng hoạt động">Ngưng hoạt động</option><option value="Bảo trì">Bảo trì</option>
              </select>
            </div>
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="action-group">
            <button type="button" className="btn btn-secondary" disabled={saving || addingStop} onClick={editing ? cancel : onClose}>{editing ? 'Hủy' : 'Đóng'}</button>
            {editing ? <button type="submit" className="btn btn-primary" disabled={saving || addingStop}>{saving ? 'Đang lưu...' : 'Lưu'}</button> :
              <>
                <button type="button" className="btn btn-primary" disabled={saving || addingStop} onClick={() => setEditing(true)}>Sửa</button>
                <button type="button" className="btn btn-secondary" disabled={saving || addingStop} onClick={remove}>Xóa tuyến</button>
              </>}
          </div>
        </form>
        <section>
          <h3>Điểm dừng từ điểm bắt đầu đến điểm kết thúc</h3>
          {loadingStops && <p role="status">Đang tải điểm dừng...</p>}
          {stopsError && <div role="alert">{stopsError}</div>}
          <button type="button" disabled={loadingStops || addingStop} onClick={() => setRevision(value => value + 1)}>Tải lại điểm dừng</button>
          {hasLoadedStops && (
            <>
              {!loadingStops && !stopsError && (stops.length ? <ol>{stops.map(stop => <li key={stop.stop_id}>{stop.stop_name || stop.stop_id} — {stop.address || 'Chưa có địa chỉ'}</li>)}</ol> : <p>Chưa có điểm dừng.</p>)}
              <div className="route-stop-form">
                <label>Điểm dừng có sẵn
                  <select className="input" value={selectedStop} onChange={event => setSelectedStop(event.target.value)} disabled={saving || addingStop || loadingStops || Boolean(stopsError)}>
                    <option value="">Chọn điểm dừng</option>
                    {availableStops.map(stop => <option key={stop.stop_id} value={stop.stop_id}>{stop.stop_name || stop.stop_id}</option>)}
                  </select>
                </label>
                <label>Vị trí trong tuyến
                  <select className="input" value={position || String(stops.length + 1)} onChange={event => setPosition(event.target.value)} disabled={saving || addingStop || loadingStops || Boolean(stopsError)}>
                    {stops.map((stop, index) => <option key={stop.stop_id} value={index + 1}>Trước {stop.stop_name || stop.stop_id}</option>)}
                    <option value={stops.length + 1}>Sau điểm dừng cuối</option>
                  </select>
                </label>
                <button type="button" onClick={addStop} disabled={saving || addingStop || loadingStops || Boolean(stopsError) || !selectedStop}>Thêm điểm dừng</button>
              </div>
            </>
          )}
          {stopMessage && <p role="status">{stopMessage}</p>}
        </section>
      </div>
    </div>
  );
}

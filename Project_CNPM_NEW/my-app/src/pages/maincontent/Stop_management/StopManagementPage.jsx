import React, { useEffect, useState } from 'react';
import axiosClient from '../../../api/AxiosClient';
import MapComponent from '../../../components/MapComponent';
import StopForm from '../Route_management/component/StopForm';

export default function StopManagementPage() {
  const [stops, setStops] = useState([]);
  const [search, setSearch] = useState('');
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
    if (editing) await axiosClient.put(`/stops/${encodeURIComponent(editing.stop_id)}`, stop);
    else await axiosClient.post('/stops', stop);
    setMessage(editing ? 'Đã cập nhật trạm.' : 'Đã tạo trạm.');
    reset();
    setRevision(value => value + 1);
  };
  const remove = async stop => {
    if (!window.confirm(`Xóa trạm ${stop.stop_name || stop.stop_id}?`)) return;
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
  const filtered = stops.filter(stop => `${stop.stop_name || ''} ${stop.stop_id} ${stop.address || ''}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div style={{ padding: 20 }}>
      <h2>Quản lý trạm xe buýt</h2>
      <p>Trạm có thể được sử dụng bởi nhiều tuyến. Chọn vị trí trên bản đồ hoặc nhập tọa độ.</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
        <div style={{ flex: '1 1 320px' }}>
          <h3>{editing ? `Sửa trạm ${editing.stop_name || editing.stop_id}` : 'Thêm trạm'}</h3>
          <StopForm key={formKey} initialStop={editing} mapSelection={mapSelection} onAdd={save} submitLabel={editing ? 'Lưu thay đổi' : 'Thêm điểm dừng'} />
          {editing && <button type="button" onClick={reset}>Hủy sửa</button>}
        </div>
        <div style={{ flex: '1 1 400px', height: 350 }}>
          <MapComponent stops={editing ? [editing] : []} onMapClick={setMapSelection} />
        </div>
      </div>
      <h3>Danh sách trạm</h3>
      <label>Tìm trạm <input value={search} onChange={event => setSearch(event.target.value)} /></label>{' '}
      <button type="button" onClick={() => setRevision(value => value + 1)}>Tải lại</button>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      {loading ? <p>Đang tải trạm...</p> : (
        <ul>
          {filtered.map(stop => <li key={stop.stop_id}>
            <strong>{stop.stop_name || stop.stop_id}</strong> ({stop.stop_id}) — {stop.address || 'Chưa có địa chỉ'} — Tuyến: {stop.route_names || 'Chưa có'}{' '}
            <button type="button" onClick={() => { setEditing(stop); setMapSelection(null); setFormKey(value => value + 1); setMessage(''); }}>Sửa</button>{' '}
            <button type="button" onClick={() => remove(stop)}>Xóa</button>
          </li>)}
        </ul>
      )}
    </div>
  );
}

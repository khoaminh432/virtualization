import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch, apiUrl } from './api/apiConfig';

const roleLabels = {
  admin: 'Quản trị viên',
  driver: 'Tài xế',
  parent: 'Phụ huynh',
};

export default function UserManagement() {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState({ username: '', password: '', role: 'parent', linked_id: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadUsers = useCallback(async () => {
    setError('');
    try {
      const response = await apiFetch(apiUrl('users'));
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || 'Không thể tải danh sách tài khoản');
      setUsers(body);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleSubmit = async event => {
    event.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const response = await apiFetch(apiUrl('users'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          linked_id: form.role === 'admin' ? null : (form.linked_id.trim() || null),
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || 'Không thể tạo tài khoản');
      setSuccess(`Đã tạo tài khoản ${body.username} với quyền ${roleLabels[body.role]}.`);
      setForm({ username: '', password: '', role: 'parent', linked_id: '' });
      await loadUsers();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section style={{ padding: 24 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(280px, 360px) minmax(0, 1fr)', gap: 24 }}>
        <form onSubmit={handleSubmit} style={{ background: '#fff', borderRadius: 12, padding: 20 }}>
          <h2 style={{ marginTop: 0 }}>Thêm tài khoản</h2>
          <label style={{ display: 'block', marginBottom: 14 }}>
            Tên tài khoản
            <input required minLength="3" maxLength="50" autoComplete="off"
              value={form.username} onChange={event => setForm({ ...form, username: event.target.value })}
              style={inputStyle} />
          </label>
          <label style={{ display: 'block', marginBottom: 14 }}>
            Mật khẩu (ít nhất 8 ký tự)
            <input required type="password" minLength="8" maxLength="72" autoComplete="new-password"
              value={form.password} onChange={event => setForm({ ...form, password: event.target.value })}
              style={inputStyle} />
          </label>
          <label style={{ display: 'block', marginBottom: 14 }}>
            Vai trò
            <select value={form.role} onChange={event => setForm({ ...form, role: event.target.value })}
              style={inputStyle}>
              <option value="admin">Quản trị viên - toàn quyền</option>
              <option value="driver">Tài xế - lịch và tuyến được phân công</option>
              <option value="parent">Phụ huynh - thông tin học sinh liên kết</option>
            </select>
          </label>
          {form.role !== 'admin' && (
            <label style={{ display: 'block', marginBottom: 14 }}>
              Mã hồ sơ liên kết (bắt buộc)
              <input required maxLength="20" value={form.linked_id}
                onChange={event => setForm({ ...form, linked_id: event.target.value })}
                placeholder={form.role === 'driver' ? 'Ví dụ: TX001' : 'Ví dụ: PH001'}
                style={inputStyle} />
            </label>
          )}
          {error && <p role="alert" style={{ color: '#b42318' }}>{error}</p>}
          {success && <p role="status" style={{ color: '#147d4b' }}>{success}</p>}
          <button type="submit" disabled={saving}
            style={{ ...buttonStyle, opacity: saving ? 0.7 : 1 }}>
            {saving ? 'Đang tạo...' : 'Tạo tài khoản'}
          </button>
        </form>

        <div style={{ background: '#fff', borderRadius: 12, padding: 20, overflowX: 'auto' }}>
          <h2 style={{ marginTop: 0 }}>Danh sách tài khoản</h2>
          {loading ? <p>Đang tải...</p> : users.length === 0 ? <p>Chưa có tài khoản.</p> : (
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead><tr>
                <th style={cellStyle}>Tên tài khoản</th>
                <th style={cellStyle}>Vai trò</th>
                <th style={cellStyle}>Mã hồ sơ</th>
                <th style={cellStyle}>Ngày tạo</th>
              </tr></thead>
              <tbody>{users.map(account => (
                <tr key={account.user_id}>
                  <td style={cellStyle}>{account.username}</td>
                  <td style={cellStyle}>{roleLabels[account.role] || account.role}</td>
                  <td style={cellStyle}>{account.linked_id || '—'}</td>
                  <td style={cellStyle}>{account.created_at
                    ? new Date(account.created_at).toLocaleDateString('vi-VN')
                    : '—'}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}

const inputStyle = {
  boxSizing: 'border-box',
  display: 'block',
  width: '100%',
  marginTop: 6,
  padding: '10px 12px',
  border: '1px solid #cbd5e1',
  borderRadius: 6,
};
const cellStyle = { padding: '11px 9px', borderBottom: '1px solid #e5e7eb' };
const buttonStyle = {
  width: '100%',
  border: 0,
  borderRadius: 6,
  padding: '11px 14px',
  background: '#2563eb',
  color: '#fff',
  fontWeight: 700,
  cursor: 'pointer',
};

import React, { useState } from 'react';
import './stopForm.css';

export default function StopForm({ onAdd, disabled, onDraftChange, children }) {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const add = async () => {
    if (!name.trim() || !address.trim()) {
      setError('Vui lòng nhập tên và địa chỉ điểm dừng.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onAdd({ stop_name: name.trim(), address: address.trim() });
      setName('');
      setAddress('');
      if (onDraftChange) onDraftChange(false);
    } catch (err) {
      console.error('Không thể thêm điểm dừng:', err);
      setError(err.response?.data?.message || 'Không thể thêm điểm dừng. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="route-stop-form">
      <label>Tên điểm dừng
        <input className="input" value={name} onChange={event => { setName(event.target.value); if (onDraftChange) onDraftChange(Boolean(event.target.value.trim() || address.trim())); }} maxLength={100} disabled={disabled || saving} />
      </label>
      <label>Địa chỉ điểm dừng
        <input className="input" value={address} onChange={event => { setAddress(event.target.value); if (onDraftChange) onDraftChange(Boolean(name.trim() || event.target.value.trim())); }} maxLength={255} disabled={disabled || saving} />
      </label>
      {children}
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={add} disabled={disabled || saving}>{saving ? 'Đang thêm...' : 'Thêm điểm dừng'}</button>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import './stopForm.css';

export default function StopForm({ onAdd, disabled, onDraftChange, mapSelection, children, initialStop, submitLabel }) {
  const [name, setName] = useState(initialStop?.stop_name || '');
  const [address, setAddress] = useState(initialStop?.address || '');
  const [latitude, setLatitude] = useState(initialStop?.latitude == null ? '' : String(initialStop.latitude));
  const [longitude, setLongitude] = useState(initialStop?.longitude == null ? '' : String(initialStop.longitude));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!mapSelection) return;
    setLatitude(String(mapSelection.lat));
    setLongitude(String(mapSelection.lng));
    if (onDraftChange) onDraftChange(true);
  }, [mapSelection, onDraftChange]);

  const add = async () => {
    const hasLatitude = latitude.trim() !== '';
    const hasLongitude = longitude.trim() !== '';
    const hasCoordinates = hasLatitude && hasLongitude;
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!name.trim() || (!address.trim() && !hasCoordinates)) {
      setError('Vui lòng nhập tên và địa chỉ hoặc đủ tọa độ điểm dừng.');
      return;
    }
    if (hasLatitude !== hasLongitude ||
        (hasCoordinates && (!Number.isFinite(lat) || lat < -90 || lat > 90 ||
          !Number.isFinite(lng) || lng < -180 || lng > 180))) {
      setError('Tọa độ không hợp lệ. Vĩ độ phải từ -90 đến 90, kinh độ từ -180 đến 180.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const stop = { stop_name: name.trim(), address: address.trim() || null };
      if (hasCoordinates) {
        stop.lat = lat;
        stop.lng = lng;
      }
      await onAdd(stop);
      setName('');
      setAddress('');
      setLatitude('');
      setLongitude('');
      if (onDraftChange) onDraftChange(false);
    } catch (err) {
      console.error('Không thể thêm điểm dừng:', err);
      setError(err.response?.data?.message || err.message || 'Không thể thêm điểm dừng. Vui lòng thử lại.');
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
      <label>Vĩ độ
        <input className="input" type="number" step="any" min="-90" max="90" value={latitude}
          onChange={event => { setLatitude(event.target.value); if (onDraftChange) onDraftChange(Boolean(name.trim() || address.trim() || event.target.value.trim() || longitude.trim())); }}
          disabled={disabled || saving} />
      </label>
      <label>Kinh độ
        <input className="input" type="number" step="any" min="-180" max="180" value={longitude}
          onChange={event => { setLongitude(event.target.value); if (onDraftChange) onDraftChange(Boolean(name.trim() || address.trim() || latitude.trim() || event.target.value.trim())); }}
          disabled={disabled || saving} />
      </label>
      {mapSelection && <p>Đã chọn vị trí trên bản đồ: {mapSelection.lat.toFixed(6)}, {mapSelection.lng.toFixed(6)}</p>}
      {children}
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={add} disabled={disabled || saving}>{saving ? 'Đang lưu...' : (submitLabel || 'Thêm điểm dừng')}</button>
    </div>
  );
}

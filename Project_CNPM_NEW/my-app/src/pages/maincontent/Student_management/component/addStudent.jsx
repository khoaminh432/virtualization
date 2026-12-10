import React, { useEffect, useState } from 'react';
import studentAPI from '../../../../api/studentAPI';
import routeAPI from '../../../../api/routeAPI';
import './addStudent.css';

function routeIdsForStop(stop) {
  if (!stop) return [];
  if (stop.route_ids != null && stop.route_ids !== '') {
    return String(stop.route_ids).split(',').filter(Boolean);
  }
  return stop.route_id == null ? [] : [String(stop.route_id)];
}

function stopBelongsToRoute(stop, routeId) {
  return !routeId || routeIdsForStop(stop).includes(String(routeId));
}

function AddStudent({ student, onSave, onClose }) {
  const [form, setForm] = useState({
    student_id: student?.student_id ?? '',
    name: student?.name ?? '',
    class_name: student?.class_name ?? '',
    school_name: student?.school_name ?? '',
    gender: student?.gender ?? '',
    parent_id: student?.parent_id ?? '',
    route_id: student?.route_id ?? '',
    stop_id: student?.stop_id ?? '',
    dropoff_stop_id: student?.dropoff_stop_id ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [options, setOptions] = useState({ parents: [], stops: [], routes: [] });
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState('');
  const [retry, setRetry] = useState(0);
  const pickupStop = options.stops.find(stop => String(stop.stop_id) === String(form.stop_id));
  const dropoffStop = options.stops.find(stop => String(stop.stop_id) === String(form.dropoff_stop_id));
  const selectedStopRouteIds = [
    pickupStop ? routeIdsForStop(pickupStop) : null,
    dropoffStop ? routeIdsForStop(dropoffStop) : null,
  ].filter(Boolean);
  const availableRouteIds = selectedStopRouteIds.length
    ? selectedStopRouteIds.reduce((common, ids) => common.filter(id => ids.includes(id)))
    : [];
  const availableRoutes = options.routes.filter(route =>
    availableRouteIds.includes(String(route.route_id))
  );
  const compatibleDropoffStops = form.route_id
    ? options.stops.filter(stop => stopBelongsToRoute(stop, form.route_id))
    : options.stops;

  useEffect(() => {
    let active = true;
    setOptionsLoading(true);
    setOptionsError('');
    Promise.all([studentAPI.getParents(), studentAPI.getStops(), routeAPI.getAll()])
      .then(([parentsResponse, stopsResponse, routesResponse]) => {
        const parents = parentsResponse.data;
        const stops = stopsResponse.data?.data;
        const routes = routesResponse.data;
        if (!Array.isArray(parents) || stopsResponse.data?.success !== true || !Array.isArray(stops) ||
            !Array.isArray(routes) ||
            parents.some(parent => !parent || parent.id == null) ||
            stops.some(stop => !stop || stop.stop_id == null)) {
          throw new Error('Dữ liệu lựa chọn không hợp lệ');
        }
        if (active) setOptions({ parents, stops, routes });
      })
      .catch(err => {
        console.error('Không thể tải phụ huynh và điểm dừng:', err);
        if (active) setOptionsError('Không thể tải danh sách phụ huynh và điểm dừng. Vui lòng thử lại.');
      })
      .finally(() => {
        if (active) setOptionsLoading(false);
      });
    return () => { active = false; };
  }, [retry]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm(previous => {
      if (name === 'route_id') {
        const nextStop = options.stops.find(stop => String(stop.stop_id) === String(previous.dropoff_stop_id));
        return {
          ...previous,
          route_id: value,
          dropoff_stop_id: nextStop && !stopBelongsToRoute(nextStop, value) ? '' : previous.dropoff_stop_id,
        };
      }
      if (name === 'stop_id' || name === 'dropoff_stop_id') {
        const nextForm = { ...previous, [name]: value };
        const nextPickup = options.stops.find(stop => String(stop.stop_id) === String(nextForm.stop_id));
        const nextDropoff = options.stops.find(stop => String(stop.stop_id) === String(nextForm.dropoff_stop_id));
        const pickupRoutes = nextPickup ? routeIdsForStop(nextPickup) : null;
        const dropoffRoutes = nextDropoff ? routeIdsForStop(nextDropoff) : null;
        const routeIsCompatible = previous.route_id && (!pickupRoutes || pickupRoutes.includes(String(previous.route_id))) &&
          (!dropoffRoutes || dropoffRoutes.includes(String(previous.route_id)));
        return {
          ...nextForm,
          route_id: routeIsCompatible ? previous.route_id : '',
        };
      }
      return { ...previous, [name]: value };
    });
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (optionsLoading || optionsError || saving) return;
    const data = Object.fromEntries(
      Object.entries(form).map(([key, value]) => [key, String(value).trim()])
    );
    if (!data.name || !data.class_name || !data.school_name) {
      setError('Vui lòng nhập họ tên, lớp và trường.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      if (!student) delete data.student_id;
      await onSave({
        ...data,
        parent_id: data.parent_id || null,
        route_id: data.route_id || null,
        stop_id: data.stop_id || null,
        dropoff_stop_id: data.dropoff_stop_id || null,
        gender: data.gender || null,
      });
    } catch (err) {
      console.error('Không thể lưu học sinh:', err);
      setError(err.response?.data?.message || 'Không thể lưu học sinh. Vui lòng thử lại.');
      setSaving(false);
    }
  };

  return (
    <div className="add-student-overlay">
      <div className="add-student-modal">
        <div className="modal-header">
          <h2>{student ? 'Chỉnh sửa học sinh' : 'Thêm học sinh mới'}</h2>
          <button type="button" className="btn-close" aria-label="Đóng" disabled={saving} onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSave} className="add-student-form">
          <div className="form-section">
            <h3>Thông tin học sinh</h3>
            <div className="form-grid">
              {student ? (
                <div className="form-group">
                  <label htmlFor="student-id">Mã học sinh</label>
                  <input id="student-id" name="student_id" value={form.student_id} disabled readOnly />
                </div>
              ) : (
                <div className="form-group auto-id-group">
                  <span className="auto-id-label">Mã học sinh</span>
                  <div className="auto-id-value">Hệ thống tự tạo sau khi lưu</div>
                </div>
              )}
              <div className="form-group">
                <label htmlFor="student-name">Họ và tên *</label>
                <input id="student-name" name="name" value={form.name} onChange={handleChange} maxLength={100} disabled={saving} required />
              </div>
              <div className="form-group">
                <label htmlFor="student-gender">Giới tính</label>
                <select id="student-gender" name="gender" value={form.gender} onChange={handleChange} disabled={saving}>
                  <option value="">Chưa chọn</option>
                  <option value="Nam">Nam</option>
                  <option value="Nữ">Nữ</option>
                  <option value="Khác">Khác</option>
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="student-class">Lớp *</label>
                <input id="student-class" name="class_name" value={form.class_name} onChange={handleChange} maxLength={100} disabled={saving} required />
              </div>
              <div className="form-group">
                <label htmlFor="student-school">Trường *</label>
                <input id="student-school" name="school_name" value={form.school_name} onChange={handleChange} maxLength={150} disabled={saving} required />
              </div>
            </div>
          </div>
          <div className="form-section">
            <h3>Liên kết phụ huynh và điểm dừng</h3>
            <p>Chọn phụ huynh và điểm dừng; có thể để trống nếu chưa có.</p>
            {optionsLoading && <p role="status">Đang tải danh sách phụ huynh và điểm dừng...</p>}
            {optionsError && (
              <div role="alert">
                <p className="error-text">{optionsError}</p>
                <button type="button" className="btn btn-secondary" onClick={() => setRetry(value => value + 1)}>Thử lại</button>
              </div>
            )}
            <div className="form-grid">
              <div className="form-group">
                <label htmlFor="student-parent">Phụ huynh</label>
                <select id="student-parent" name="parent_id" value={form.parent_id} onChange={handleChange} disabled={saving || optionsLoading || Boolean(optionsError)}>
                  <option value="">Chưa chọn phụ huynh</option>
                  {form.parent_id && !options.parents.some(parent => String(parent.id) === String(form.parent_id)) &&
                    <option value={form.parent_id}>Không tìm thấy phụ huynh ({form.parent_id})</option>}
                  {options.parents.map(parent => (
                    <option key={parent.id} value={parent.id}>{parent.name || 'Chưa có tên'} ({parent.id})</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="student-pickup">Điểm đón</label>
                <select id="student-pickup" name="stop_id" value={form.stop_id} onChange={handleChange} disabled={saving || optionsLoading || Boolean(optionsError)}>
                  <option value="">Chưa chọn điểm đón</option>
                  {form.stop_id && !options.stops.some(stop => String(stop.stop_id) === String(form.stop_id)) &&
                    <option value={form.stop_id}>Không tìm thấy điểm dừng ({form.stop_id})</option>}
                  {options.stops.map(stop => (
                    <option key={stop.stop_id} value={stop.stop_id}>
                      {[stop.stop_name || 'Chưa có tên', stop.stop_id, stop.route_name || stop.route_id, stop.address].filter(Boolean).join(' - ')}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="student-dropoff">Điểm trả</label>
                <select id="student-dropoff" name="dropoff_stop_id" value={form.dropoff_stop_id} onChange={handleChange}
                  disabled={saving || optionsLoading || Boolean(optionsError)}>
                  <option value="">Chưa chọn điểm trả</option>
                  {form.dropoff_stop_id && !options.stops.some(stop => String(stop.stop_id) === String(form.dropoff_stop_id)) &&
                    <option value={form.dropoff_stop_id}>Không tìm thấy điểm dừng ({form.dropoff_stop_id})</option>}
                  {form.dropoff_stop_id && options.stops.some(stop => String(stop.stop_id) === String(form.dropoff_stop_id)) &&
                    !compatibleDropoffStops.some(stop => String(stop.stop_id) === String(form.dropoff_stop_id)) &&
                    <option value={form.dropoff_stop_id}>{dropoffStop?.stop_name || form.dropoff_stop_id} (không thuộc tuyến)</option>}
                  {compatibleDropoffStops.map(stop => (
                    <option key={stop.stop_id} value={stop.stop_id}>
                      {[stop.stop_name || 'Chưa có tên', stop.stop_id, stop.route_name || stop.route_id, stop.address].filter(Boolean).join(' - ')}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group route-choice-group">
                <label htmlFor="student-route">Tuyến xe</label>
                <select id="student-route" name="route_id" value={form.route_id} onChange={handleChange}
                  disabled={saving || optionsLoading || Boolean(optionsError) || !pickupStop}
                  aria-describedby="student-route-hint">
                  <option value="">{pickupStop ? 'Chọn tuyến đi qua điểm đón' : 'Chọn điểm đón để xem tuyến'}</option>
                  {form.route_id && !availableRoutes.some(route => String(route.route_id) === String(form.route_id)) &&
                    <option value={form.route_id}>Không tìm thấy tuyến ({form.route_id})</option>}
                  {availableRoutes.map(route => (
                    <option key={route.route_id} value={route.route_id}>
                      {route.route_name || route.route_id} ({route.route_id})
                    </option>
                  ))}
                </select>
                <small id="student-route-hint">
                  {!pickupStop
                    ? 'Các tuyến sẽ xuất hiện sau khi chọn điểm đón.'
                    : availableRoutes.length
                      ? `${availableRoutes.length} tuyến đi qua điểm dừng đã chọn.`
                      : 'Điểm dừng này chưa được gán cho tuyến nào.'}
                </small>
              </div>
            </div>
          </div>
          {error && <p className="error-text" role="alert">{error}</p>}
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={saving || optionsLoading || Boolean(optionsError)}>
              {saving ? 'Đang lưu...' : student ? 'Lưu thay đổi' : 'Thêm học sinh'}
            </button>
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={onClose}>Hủy</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default AddStudent;

import React, { useEffect, useState } from 'react';
import parentAPI from '../../../api/parentAPI';
import './parentManagement.css';

const emptyForm = { parent_id: '', name: '', phone: '', email: '', age: '', sex: '', user_id: '' };

function ParentManagementPage() {
  const [parents, setParents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [query, setQuery] = useState('');
  const [form, setForm] = useState(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    parentAPI.getAll()
      .then(response => {
        if (response.data?.success !== true || !Array.isArray(response.data.data)) {
          throw new Error('Dữ liệu phụ huynh không hợp lệ');
        }
        if (active) setParents(response.data.data);
      })
      .catch(err => {
        console.error('Không thể tải danh sách phụ huynh:', err);
        if (active) setError('Không thể tải danh sách phụ huynh. Vui lòng thử lại.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);

  const openForm = (parent) => {
    setEditing(Boolean(parent));
    setForm(parent ? Object.fromEntries(Object.keys(emptyForm).map(key => [key, parent[key] ?? ''])) : { ...emptyForm });
    setFormError('');
  };

  const save = async (event) => {
    event.preventDefault();
    const name = form.name.trim();
    const id = form.parent_id.trim();
    if (!name || !id) {
      setFormError('Vui lòng nhập mã và tên phụ huynh.');
      return;
    }
    const age = form.age === '' ? null : Number(form.age);
    const userId = form.user_id === '' ? null : Number(form.user_id);
    if ((age !== null && (!Number.isInteger(age) || age < 0)) ||
        (userId !== null && (!Number.isInteger(userId) || userId < 1))) {
      setFormError('Tuổi và mã tài khoản phải là số nguyên hợp lệ.');
      return;
    }
    const data = {
      name, phone: form.phone.trim() || null, email: form.email.trim() || null,
      age, sex: form.sex || null, user_id: userId,
    };
    setSaving(true);
    setFormError('');
    try {
      const response = editing ? await parentAPI.update(id, data) : await parentAPI.create({ parent_id: id, ...data });
      if (response.data?.success !== true) throw new Error('API không xác nhận lưu phụ huynh');
      setForm(null);
      setRevision(value => value + 1);
    } catch (err) {
      console.error('Không thể lưu phụ huynh:', err);
      setFormError(err.response?.data?.message || 'Không thể lưu phụ huynh. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (parent) => {
    if (!window.confirm(`Xóa phụ huynh ${parent.name || parent.parent_id}?`)) return;
    setSaving(true);
    setActionError('');
    try {
      const response = await parentAPI.remove(parent.parent_id);
      if (response.data?.success !== true) throw new Error('API không xác nhận xóa phụ huynh');
      setRevision(value => value + 1);
    } catch (err) {
      console.error('Không thể xóa phụ huynh:', err);
      setActionError(err.response?.data?.message || 'Không thể xóa phụ huynh. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  const filtered = parents.filter(parent =>
    [parent.parent_id, parent.name, parent.phone].some(value =>
      String(value ?? '').toLowerCase().includes(query.trim().toLowerCase())));

  if (form) {
    return (
      <div className="parent-page">
        <button className="parent-back" type="button" disabled={saving} onClick={() => setForm(null)}>
          <span aria-hidden="true">←</span> Quay lại danh sách
        </button>
        <div className="parent-form-card">
          <div className="parent-form-header">
            <div className="parent-form-icon" aria-hidden="true"><i className="fas fa-user" /></div>
            <div>
              <h1>{editing ? 'Chỉnh sửa phụ huynh' : 'Thêm phụ huynh'}</h1>
              <p>{editing ? 'Cập nhật thông tin phụ huynh trong hệ thống.' : 'Nhập thông tin để thêm phụ huynh vào hệ thống.'}</p>
            </div>
          </div>
          <form className="parent-form" onSubmit={save}>
            <div className="parent-section-heading">
              <h2>Thông tin phụ huynh</h2>
              <p>Các trường có dấu * là bắt buộc.</p>
            </div>
            <div className="parent-form-grid">
              {[
                ['parent_id', 'Mã phụ huynh', 'text', 20],
                ['name', 'Họ và tên', 'text', 100],
                ['phone', 'Số điện thoại', 'tel', 15],
                ['email', 'Email', 'email', 255],
                ['age', 'Tuổi', 'number'],
                ['user_id', 'Mã tài khoản', 'number'],
              ].map(([key, label, type, maxLength]) => (
                <div className="parent-field" key={key}>
                  <label htmlFor={`parent-${key}`}>{label}{(key === 'parent_id' || key === 'name') && ' *'}</label>
                  <input id={`parent-${key}`} type={type} value={form[key]} maxLength={maxLength}
                    min={key === 'age' ? 0 : key === 'user_id' ? 1 : undefined}
                    required={key === 'parent_id' || key === 'name'} disabled={saving || (editing && key === 'parent_id')}
                    onChange={event => setForm(previous => ({ ...previous, [key]: event.target.value }))} />
                </div>
              ))}
              <div className="parent-field">
                <label htmlFor="parent-sex">Giới tính</label>
                <select id="parent-sex" value={form.sex} disabled={saving}
                  onChange={event => setForm(previous => ({ ...previous, sex: event.target.value }))}>
                  <option value="">Chưa chọn</option><option value="Nam">Nam</option>
                  <option value="Nữ">Nữ</option><option value="Khác">Khác</option>
                </select>
              </div>
            </div>
            {formError && <p role="alert" className="parent-alert">{formError}</p>}
            <div className="parent-form-actions">
              <button className="parent-button parent-button--secondary" type="button" disabled={saving} onClick={() => setForm(null)}>Hủy</button>
              <button className="parent-button parent-button--primary" type="submit" disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="parent-page">
      <header className="parent-page-header">
        <div>
          <h1><i className="fas fa-users" aria-hidden="true" /> Quản lý phụ huynh</h1>
          <p>Quản lý thông tin và liên hệ của phụ huynh học sinh</p>
        </div>
        <button className="parent-button parent-button--primary" type="button" disabled={saving} onClick={() => openForm(null)}>
          <span aria-hidden="true">＋</span> Thêm phụ huynh
        </button>
      </header>

      <div className="parent-toolbar">
        <div className="parent-search">
          <i className="fas fa-search" aria-hidden="true" />
          <input aria-label="Tìm phụ huynh" placeholder="Tìm theo mã, tên hoặc số điện thoại" value={query} onChange={event => setQuery(event.target.value)} />
        </div>
        {!loading && !error && <span className="parent-count">Hiển thị {filtered.length} / {parents.length} phụ huynh</span>}
      </div>

      {actionError && <p role="alert" className="parent-alert">{actionError}</p>}
      {loading && <div className="parent-state" role="status">Đang tải danh sách phụ huynh...</div>}
      {error && <div className="parent-state" role="alert"><p>{error}</p><button className="parent-button parent-button--secondary" type="button" onClick={() => setRevision(value => value + 1)}>Tải lại</button></div>}
      {!loading && !error && !filtered.length && (
        <div className="parent-state">
          <div className="parent-state-icon" aria-hidden="true"><i className="fas fa-users" /></div>
          <p>Không tìm thấy phụ huynh.</p>
          <span>{query.trim() ? 'Hãy thử tìm bằng tên, mã hoặc số điện thoại khác.' : 'Thêm phụ huynh để bắt đầu quản lý.'}</span>
        </div>
      )}
      {!loading && !error && filtered.length > 0 && (
        <div className="parent-grid">
          {filtered.map(parent => (
            <section className="parent-card" key={parent.parent_id}>
              <div className="parent-card-header">
                <div className="parent-avatar" aria-hidden="true">{parent.name?.trim().charAt(0).toUpperCase() || '?'}</div>
                <div className="parent-identity">
                  <span className="parent-id">{parent.parent_id}</span>
                  <h2>{parent.name || 'Chưa có tên'}</h2>
                </div>
              </div>
              <div className="parent-card-info">
                <div><i className="fas fa-phone" aria-hidden="true" /><span><small>Số điện thoại</small>{parent.phone || 'Chưa có'}</span></div>
                <div><i className="fas fa-envelope" aria-hidden="true" /><span><small>Email</small>{parent.email || 'Chưa có'}</span></div>
              </div>
              <div className="parent-card-actions">
                <button className="parent-button parent-button--secondary" type="button" disabled={saving} onClick={() => openForm(parent)}><i className="fas fa-pen" aria-hidden="true" /> Chỉnh sửa</button>
                <button className="parent-button parent-button--danger" type="button" disabled={saving} onClick={() => remove(parent)}><i className="fas fa-trash" aria-hidden="true" /> Xóa</button>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export default ParentManagementPage;

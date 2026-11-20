import React, { useState } from 'react';
import AddStudent from '../addStudent';
import './style.css';

function DetailStudent({ tempStudent, backToList, onSave, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const handleDelete = async () => {
    if (!window.confirm(`Xóa học sinh ${tempStudent.name || tempStudent.student_id}? Lịch sử đón trả liên quan cũng sẽ bị xóa.`)) return;
    setDeleting(true);
    setError('');
    try {
      await onDelete(tempStudent.student_id);
    } catch (err) {
      console.error('Không thể xóa học sinh:', err);
      setError(err.response?.data?.message || 'Không thể xóa học sinh. Vui lòng thử lại.');
      setDeleting(false);
    }
  };

  if (editing) {
    return <AddStudent student={tempStudent} onSave={onSave} onClose={() => setEditing(false)} />;
  }

  const sections = [
    { title: 'Thông tin cá nhân', fields: [
      ['Họ và tên', tempStudent.name], ['Mã học sinh', tempStudent.student_id],
      ['Giới tính', tempStudent.gender],
    ] },
    { title: 'Thông tin học tập', fields: [
      ['Lớp', tempStudent.class_name], ['Trường', tempStudent.school_name],
      ['Tuyến', tempStudent.route_name || tempStudent.route_id],
    ] },
    { title: 'Thông tin phụ huynh', fields: [
      ['Mã phụ huynh', tempStudent.parent_id], ['Họ tên', tempStudent.parent_name],
      ['Số điện thoại', tempStudent.parent_phone], ['Email', tempStudent.parent_email],
    ] },
    { title: 'Thông tin điểm dừng', fields: [
      ['Mã điểm đón', tempStudent.stop_id], ['Điểm đón', tempStudent.pickup_stop_name],
      ['Địa chỉ điểm đón', tempStudent.pickup_address], ['Mã điểm trả', tempStudent.dropoff_stop_id],
      ['Điểm trả', tempStudent.dropoff_stop_name], ['Địa chỉ điểm trả', tempStudent.dropoff_address],
    ] },
  ];

  return (
    <div className="container-detail-student">
      <div className="header-detail-student">
        <button className="btn-back-icon" disabled={deleting} onClick={backToList}>← Quay lại</button>
        <h1>Chi tiết học sinh</h1>
        <div className="student-id">ID: {tempStudent.student_id ?? 'N/A'}</div>
      </div>
      <div className="content">
        {sections.map(section => (
          <section className="info-card" key={section.title}>
            <h2 className="card-title">{section.title}</h2>
            <div className="info-grid">
              {section.fields.map(([label, value]) => (
                <div className="info-item" key={label}>
                  <span className="info-label">{label}</span>
                  <span className="info-value">{value || 'N/A'}</span>
                </div>
              ))}
            </div>
          </section>
        ))}
        {error && <p className="error-text" role="alert">{error}</p>}
      </div>
      <div className="btn-group">
        <button className="btn btn-secondary" disabled={deleting} onClick={backToList}>Quay lại</button>
        <button className="btn btn-primary" disabled={deleting} onClick={() => setEditing(true)}>Chỉnh sửa</button>
        <button className="btn btn-secondary" disabled={deleting} onClick={handleDelete}>
          {deleting ? 'Đang xóa...' : 'Xóa học sinh'}
        </button>
      </div>
    </div>
  );
}

export default DetailStudent;

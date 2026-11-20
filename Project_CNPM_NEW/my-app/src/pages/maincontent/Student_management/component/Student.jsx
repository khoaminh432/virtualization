// PassengerCard.jsx
import React from 'react';
import './styleComponent.css';

const PassengerCard = ({ Tempstudent, onDetails = () => {} }) => {
  const { student_id, name, route_id, route_name, pickup_address } = Tempstudent;

  return (
    <article className="passenger-card">
      <header className="passenger-card__header">
        <span className="passenger-card__id">ID: {student_id}</span>
      </header>

      <div className="passenger-card__avatar-wrap">
        <div className="passenger-card__avatar">
          <div className="passenger-card__avatar-fallback">
            {name ? name.charAt(0).toUpperCase() : '?'}
          </div>
        </div>
      </div>

      <div className="passenger-card__body">
        <h2 className="passenger-card__name">{name || 'Chưa có tên'}</h2>

        <div className="passenger-card__info">
          <div className="info-row">
            <span className="info-icon">🚌</span>
            <span className="info-text">{route_name || route_id || 'Chưa có tuyến'}</span>
          </div>

          <div className="info-row">
            <span className="info-icon">📍</span>
            <span className="info-text">{pickup_address || 'Chưa có địa chỉ điểm đón'}</span>
          </div>
        </div>

        <div className="passenger-card__actions">
          <button className="btn btn--primary" onClick={() => onDetails(Tempstudent)}>Xem chi tiết</button>
        </div>
      </div>
    </article>
  );
};

export default PassengerCard;
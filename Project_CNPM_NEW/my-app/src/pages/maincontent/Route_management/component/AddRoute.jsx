import React, { useEffect, useState } from 'react';
import './addRoute.css';

import MapComponent from "./../../../../components/MapComponent"
import SearchSuggestAddress from '../../../../components/MapHandle/SearchSuggestAddress';
import routeAPI from '../../../../api/routeAPI';
import { searchAddress } from '../../../../api/OpenStreetMap';

function getCoordinates(point) {
  const rawLat = point?.lat ?? point?.latitude;
  const rawLng = point?.lng ?? point?.longitude;
  if (rawLat == null || rawLng == null || rawLat === '' || rawLng === '') return null;
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    return null;
  }
  return { lat, lng };
}

function AddRoute({onclose, onSave}) {
  const [stations,setStation]= useState([]);
  const [loadingStops, setLoadingStops] = useState(true);
  const [stopsError, setStopsError] = useState('');
  const [reloadStops, setReloadStops] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(()=>{
    let active = true;
    setLoadingStops(true);
    setStopsError('');
    routeAPI.getStops()
      .then(response => {
        if (response.data?.success !== true || !Array.isArray(response.data.data)) throw new Error('Dữ liệu điểm dừng không hợp lệ');
        if (active) {
          const available = response.data.data;
          setStation(available);
          setSelectedStations(previous => previous.filter(id => available.some(stop => stop.stop_id === id)));
        }
      })
      .catch(err => {
        console.error('Không thể tải điểm dừng:', err);
        if (active) setStopsError('Không thể tải danh sách điểm dừng.');
      })
      .finally(() => { if (active) setLoadingStops(false); });
    return () => { active = false; };
  }, [reloadStops]);
  const [positions,setPosition] = useState({
    start: null,
    end: null
  })
  const handleStartLocation = (geometry)=>{
    
    if(geometry){
      setPosition(pos=>({...pos,start:geometry}))
      setStartAddress(geometry.address || '');
    }
    
  }
  const handleEndLocation = (geometry)=>{
    
    if(geometry){
      setPosition(pos=>({...pos,end:geometry}))
      setEndAddress(geometry.address || '');
    }
  }
  const [startAddress, setStartAddress] = useState('');
  const [endAddress, setEndAddress] = useState('');
  const [routeName, setRouteName] = useState('');
  const [routeId, setRouteId] = useState('');
  const [selectedStations, setSelectedStations] = useState([]);
  const [resolvingStation, setResolvingStation] = useState(null);
  const [stationError, setStationError] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');

  const toggleStation = async (id) => {
    if (resolvingStation) return;
    if (selectedStations.includes(id)) {
      setSelectedStations(previous => previous.filter(stationId => stationId !== id));
      setStationError('');
      return;
    }

    const stop = stations.find(station => station.stop_id === id);
    if (!stop) return;

    let coordinates = getCoordinates(stop);
    setStationError('');
    if (!coordinates) {
      if (!stop.address) {
        setStationError(`Trạm "${stop.stop_name || id}" chưa có địa chỉ hoặc tọa độ nên không hiển thị trên bản đồ.`);
      } else {
        setResolvingStation(id);
        try {
          const results = await searchAddress(stop.address);
          coordinates = results?.[0] ? getCoordinates({ lat: results[0].lat, lng: results[0].lon }) : null;
          if (!coordinates) throw new Error('Không tìm thấy tọa độ cho trạm này.');
          setStation(previous => previous.map(item =>
            item.stop_id === id ? { ...item, lat: coordinates.lat, lng: coordinates.lng } : item
          ));
        } catch (error) {
          console.error('Không thể xác định tọa độ trạm:', error);
          setStationError(`Không thể xác định vị trí trạm "${stop.stop_name || id}"; trạm vẫn được thêm vào tuyến.`);
        } finally {
          setResolvingStation(null);
        }
      }
    }

    setSelectedStations(previous => previous.includes(id) ? previous : [...previous, id]);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving || loadingStops || stopsError || resolvingStation) return;
    if (!routeId.trim() || !routeName.trim()) {
      setError('Vui lòng nhập mã và tên tuyến.');
      return;
    }
    if (startAddress.trim().length > 1000 || endAddress.trim().length > 1000) {
      setError('Điểm bắt đầu và điểm kết thúc không được vượt quá 1000 ký tự. Vui lòng chỉnh sửa địa chỉ.');
      return;
    }
    if (!selectedStations.length) {
      setError('Vui lòng chọn ít nhất một trạm có sẵn.');
      return;
    }
    const payload = {
      route_id: routeId.trim(),
      route_name: routeName.trim(),
      start_point: startAddress.trim() || null,
      end_point: endAddress.trim() || null,
      stop_ids: Array.from(selectedStations),
      planned_start: startTime || null,
      planned_end: endTime || null,
      status: 'Đang hoạt động'
    };
    setSaving(true);
    setError('');
    try {
      await onSave(payload);
    } catch (err) {
      console.error('Không thể tạo tuyến:', err);
      console.error('Payload gửi đi:', payload);
      console.error('Chi tiết lỗi:', err.response?.data || err.message);
      setError(err.response?.data?.message || 'Không thể tạo tuyến. Vui lòng thử lại.');
      setSaving(false);
    }
  };

  const selectedList = selectedStations.map(id => stations.find(station => station.stop_id === id)).filter(Boolean);
  const routeDisplay = routeName || "";
  return (
    <div className="add-route-wrap" >
      <header className="add-route-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1>Chọn / Tạo tuyến đường</h1>
          <button 
            className="btn-close-route" 
            disabled={saving}
            onClick={()=>onclose()}
            style={{ 
              background: '#ef4444', 
              color: '#fff', 
              border: 'none', 
              padding: '8px 12px',
              borderRadius: '6px',
              cursor: 'pointer',
              fontWeight: '600',
              fontSize: '14px'
            }}
          >
            ✕ Đóng
          </button>
        </div>
        <form className="search-row" onSubmit={(e) => e.preventDefault()}>
          <SearchSuggestAddress placeholderinput="nhập địa chỉ bắt đầu" className="search-input"  onAddressSelect={handleStartLocation}/>
          <SearchSuggestAddress placeholderinput="nhập địa chỉ kết thúc" className="search-input" onAddressSelect={handleEndLocation}/>
        </form>
      </header>

      <div className="add-route-main">
        <section className="left-card">
          <form className="form-card" onSubmit={handleSave} style={{width:"auto"}}>
            <h2 className="section-title">Tạo Tuyến xe mới</h2>
            <label htmlFor="route-id">Mã tuyến *</label>
            <input id="route-id" className="text-input" value={routeId} onChange={e => setRouteId(e.target.value)} maxLength={20} disabled={saving} required />
            <label htmlFor="route-name">Tên tuyến *</label>
              <input
                id="route-name"
                className="text-input"
                type="text"
                placeholder="Nhập tên tuyến (VD: Suối Tiên - Bến Thành)"
                value={routeName}
                onChange={e => setRouteName(e.target.value)}
                maxLength={100}
                disabled={saving}
                required
              />
            <label htmlFor="route-start">Điểm bắt đầu</label>
            <input id="route-start" className="text-input" value={startAddress} onChange={e => { setStartAddress(e.target.value); setPosition(pos => ({ ...pos, start: null })); }} maxLength={1000} disabled={saving} />
            <label htmlFor="route-end">Điểm kết thúc</label>
            <input id="route-end" className="text-input" value={endAddress} onChange={e => { setEndAddress(e.target.value); setPosition(pos => ({ ...pos, end: null })); }} maxLength={1000} disabled={saving} />

            <div className="divider" />

            <h3 className="sub-title">Chọn điểm dừng có sẵn</h3>
            <p>Các trạm được đi qua theo thứ tự chọn và có thể dùng chung giữa các tuyến.</p>
            {!loadingStops && !stopsError && <button type="button" disabled={saving || Boolean(resolvingStation)} onClick={() => setReloadStops(value => value + 1)}>Tải lại điểm dừng</button>}
            {loadingStops && <p role="status">Đang tải điểm dừng...</p>}
            {stopsError && <div role="alert">{stopsError} <button type="button" onClick={() => setReloadStops(value => value + 1)}>Thử lại</button></div>}
            {!loadingStops && !stopsError && !stations.length && <p>Chưa có điểm dừng. Hãy tạo trạm trong mục Quản lý trạm xe buýt.</p>}
            {stationError && <p role="alert">{stationError}</p>}
            {selectedList.some(stop => !getCoordinates(stop)) && <p role="status">Một số trạm chưa có tọa độ và không xuất hiện trong đường xem trước. Hãy cập nhật trạm trong mục Quản lý trạm xe buýt.</p>}
            {resolvingStation && <p role="status">Đang xác định vị trí trạm...</p>}
            <div className="stations-list">
              {stations.map((s, idx) => {
                const id = `station-${idx}`;
                return (
                  <label key={s.stop_id} htmlFor={id} className={`station-item ${selectedStations.includes(s.stop_id) ? 'active' : ''}`}>
                    <input
                      id={id}
                      type="checkbox"
                      checked={selectedStations.includes(s.stop_id)}
                      onChange={() => toggleStation(s.stop_id)}
                      disabled={saving || Boolean(resolvingStation)}
                    />
                    <span className="station-name">{selectedStations.includes(s.stop_id) ? `${selectedStations.indexOf(s.stop_id) + 1}. ` : ''}{s.stop_name || 'Chưa có tên'} ({s.stop_id})</span>
                  </label>
                );
              })}

              
            </div>

            <div className="divider" />

            <h3 className="sub-title">Thời gian hoạt động</h3>
            <div className="time-row">
              <input
                className="time-input"
                type="time"
                value={startTime}
                onChange={e => setStartTime(e.target.value)}
                aria-label="Bắt đầu"
                disabled={saving}
              />
              <input
                className="time-input"
                type="time"
                value={endTime}
                onChange={e => setEndTime(e.target.value)}
                aria-label="Kết thúc"
                disabled={saving}
              />
            </div>

            <div className="route-preview">
              <strong>Tuyến:{routeDisplay}</strong>
              
              <div className="stations-preview">
                <div>Bắt đầu: {startAddress || 'Chưa có'}</div>
                {selectedList.length
                  ? selectedList.map((stop, index) => (
                    <div key={stop.stop_id || `${stop.stop_name}-${index}`}>Trạm {index + 1}: {stop.stop_name}</div>
                  ))
                  : <span className="muted">Chưa chọn trạm</span>}
                <div>Kết thúc: {endAddress || 'Chưa có'}</div>
              </div>
            </div>

            {error && <p role="alert">{error}</p>}
            <div className="form-actions-add-route">
              <button type="submit" className="save-btn" disabled={saving || loadingStops || Boolean(stopsError) || Boolean(resolvingStation)}>{saving ? 'Đang lưu...' : 'Lưu Tuyến xe'}</button>
              <button type="button" className="cancel-btn" disabled={saving} onClick={onclose}>Hủy</button>
            </div>
          </form>
        </section>

        <aside className="right-card" style={{height:"auto"}}>
          <div className="map-card" style={{height:"100%" ,width:"100%"}} >
            <MapComponent positionCurrent={positions} stops={selectedList} />
          </div>
        </aside>
      </div>
    </div>
  );
}

export default AddRoute;
// ...existing code...
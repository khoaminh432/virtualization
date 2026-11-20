import React, { useEffect, useState } from 'react';
import './addRoute.css';

import MapComponent from "./../../../../components/MapComponent"
import SearchSuggestAddress from '../../../../components/MapHandle/SearchSuggestAddress';
import routeAPI from '../../../../api/routeAPI';
import StopForm from './StopForm';

function listtoString(list){
  let stopNames = "";

 list.forEach(temp => {
  stopNames += temp.stop_name + "->";
});
return stopNames.slice(0, -2);
}

// Tính khoảng cách giữa 2 điểm (Haversine formula) - trả về km
function calculateDistance(lat1, lng1, lat2, lng2) {
  const R = 6371; // km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Tìm vị trí chèn tối ưu cho trạm mới trong danh sách
function findOptimalPosition(newStop, selectedStations, allStations, startPos, endPos) {
  if (selectedStations.length === 0) return 0;
  
  const newLat = newStop.lat || newStop.latitude;
  const newLng = newStop.lng || newStop.longitude;
  
  if (!Number.isFinite(newLat) || !Number.isFinite(newLng)) return selectedStations.length;
  
  let minIncrease = Infinity;
  let bestPosition = selectedStations.length;
  
  // Thử chèn vào mỗi vị trí
  for (let i = 0; i <= selectedStations.length; i++) {
    let distance = 0;
    
    // Từ điểm bắt đầu đến trạm mới
    if (i === 0 && startPos) {
      distance += calculateDistance(startPos.lat, startPos.lng, newLat, newLng);
    } else if (i > 0) {
      const prevStop = allStations.find(s => s.stop_id === selectedStations[i - 1]);
      if (prevStop && Number.isFinite(prevStop.latitude) && Number.isFinite(prevStop.longitude)) {
        distance += calculateDistance(prevStop.latitude, prevStop.longitude, newLat, newLng);
      }
    }
    
    // Từ trạm mới đến trạm tiếp theo
    if (i < selectedStations.length) {
      const nextStop = allStations.find(s => s.stop_id === selectedStations[i]);
      if (nextStop && Number.isFinite(nextStop.latitude) && Number.isFinite(nextStop.longitude)) {
        distance += calculateDistance(newLat, newLng, nextStop.latitude, nextStop.longitude);
      }
    } else if (endPos) {
      // Nếu là vị trí cuối, tính đến điểm kết thúc
      distance += calculateDistance(newLat, newLng, endPos.lat, endPos.lng);
    }
    
    if (distance < minIncrease) {
      minIncrease = distance;
      bestPosition = i;
    }
  }
  
  return bestPosition;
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
          const available = response.data.data.filter(stop => stop.route_id == null);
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
  const [newStops, setNewStops] = useState([]);
  const [stopDraftDirty, setStopDraftDirty] = useState(false);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');

  const toggleStation = (id) => {
    setSelectedStations(prev => {
      if (prev.includes(id)) {
        // Bỏ trạm
        return prev.filter(sid => sid !== id);
      } else {
        // Thêm trạm - tính vị trí tối ưu
        const newStop = stations.find(s => s.stop_id === id);
        if (newStop && (Number.isFinite(newStop.latitude) || Number.isFinite(newStop.lat))) {
          const position = findOptimalPosition(
            { lat: newStop.latitude || newStop.lat, lng: newStop.longitude || newStop.lng },
            prev,
            stations,
            positions.start,
            positions.end
          );
          
          // Chèn vào vị trí tối ưu
          const arr = [...prev];
          arr.splice(position, 0, id);
          return arr;
        }
        return [...prev, id];
      }
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving || loadingStops || stopsError || stopDraftDirty) return;
    if (!routeId.trim() || !routeName.trim()) {
      setError('Vui lòng nhập mã và tên tuyến.');
      return;
    }
    const payload = {
      route_id: routeId.trim(),
      route_name: routeName.trim(),
      start_point: startAddress.trim() || null,
      end_point: endAddress.trim() || null,
      stop_ids: Array.from(selectedStations),
      ...(newStops.length ? { new_stops: newStops } : {}),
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
            <input id="route-start" className="text-input" value={startAddress} onChange={e => { setStartAddress(e.target.value); setPosition(pos => ({ ...pos, start: null })); }} maxLength={150} disabled={saving} />
            <label htmlFor="route-end">Điểm kết thúc</label>
            <input id="route-end" className="text-input" value={endAddress} onChange={e => { setEndAddress(e.target.value); setPosition(pos => ({ ...pos, end: null })); }} maxLength={150} disabled={saving} />

            <div className="divider" />

            <h3 className="sub-title">Điểm dừng chưa thuộc tuyến</h3>
            <p>Các điểm có sẵn được đi qua theo thứ tự chọn, sau đó đến các điểm mới.</p>
            {!loadingStops && !stopsError && <button type="button" disabled={saving} onClick={() => setReloadStops(value => value + 1)}>Tải lại điểm dừng</button>}
            {loadingStops && <p role="status">Đang tải điểm dừng...</p>}
            {stopsError && <div role="alert">{stopsError} <button type="button" onClick={() => setReloadStops(value => value + 1)}>Thử lại</button></div>}
            {!loadingStops && !stopsError && !stations.length && <p>Không có điểm dừng chưa thuộc tuyến.</p>}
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
                      disabled={saving}
                    />
                    <span className="station-name">{s.stop_name || 'Chưa có tên'} ({s.stop_id})</span>
                  </label>
                );
              })}

              
            </div>

            <h3 className="sub-title">Tạo điểm dừng mới</h3>
            <StopForm disabled={saving} onDraftChange={setStopDraftDirty} onAdd={stop => setNewStops(previous => [...previous, stop])} />
            {stopDraftDirty && <p>Thêm hoặc xóa nội dung điểm dừng đang nhập trước khi lưu tuyến.</p>}
            {newStops.length > 0 && <ol>
              {newStops.map((stop, index) => <li key={index}>
                {stop.stop_name} — {stop.address}{' '}
                <button type="button" disabled={saving} onClick={() => setNewStops(previous => previous.filter((_, i) => i !== index))} aria-label={`Bỏ điểm dừng mới ${index + 1}`}>Bỏ</button>
              </li>)}
            </ol>}
            <p>Điểm dừng được lưu bằng địa chỉ; cơ sở dữ liệu chưa có tọa độ để hiển thị điểm trên bản đồ.</p>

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
                {selectedList.length || newStops.length ? listtoString([...selectedList, ...newStops]): <span className="muted">Chưa chọn trạm</span>}
                <div>Kết thúc: {endAddress || 'Chưa có'}</div>
              </div>
            </div>

            {error && <p role="alert">{error}</p>}
            <div className="form-actions-add-route">
              <button type="submit" className="save-btn" disabled={saving || loadingStops || Boolean(stopsError) || stopDraftDirty}>{saving ? 'Đang lưu...' : 'Lưu Tuyến xe'}</button>
              <button type="button" className="cancel-btn" disabled={saving} onClick={onclose}>Hủy</button>
            </div>
          </form>
        </section>

        <aside className="right-card" style={{height:"auto"}}>
          <div className="map-card" style={{height:"100%" ,width:"100%"}} >
            {/* Nếu có component map sẵn thì thay placeholder bằng MapComponent */}
            <MapComponent positionCurrent={positions} stops={selectedList}/>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default AddRoute;
// ...existing code...
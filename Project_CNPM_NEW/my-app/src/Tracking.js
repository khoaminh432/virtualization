import React, { useEffect, useMemo, useState } from 'react';
import axiosClient from './api/AxiosClient';
import routeAPI from './api/routeAPI';
import { createRoute, searchAddress } from './api/OpenStreetMap';
import TrackingMap from './components/MapTracking/TrackingMap';
import './Tracking.css';

const addressCache = new Map();
let geocodeQueue = Promise.resolve();
let nextGeocodeTime = 0;

function coordinates(latValue, lngValue) {
  if (latValue == null || lngValue == null || latValue === '' || lngValue === '') return null;
  const lat = Number(latValue);
  const lng = Number(lngValue);
  return Number.isFinite(lat) && lat >= -90 && lat <= 90 &&
    Number.isFinite(lng) && lng >= -180 && lng <= 180 ? { lat, lng } : null;
}

function resolveAddress(address, isActive) {
  if (addressCache.has(address)) return Promise.resolve(addressCache.get(address));
  const task = geocodeQueue.then(async () => {
    if (!isActive()) return null;
    if (addressCache.has(address)) return addressCache.get(address);
    const wait = Math.max(0, nextGeocodeTime - Date.now());
    if (wait) await new Promise(resolve => setTimeout(resolve, wait));
    if (!isActive()) return null;
    nextGeocodeTime = Date.now() + 1100;
    const results = await searchAddress(address);
    if (!Array.isArray(results)) throw new Error('Dữ liệu tìm kiếm địa chỉ không hợp lệ');
    const candidates = results.filter(result => coordinates(result.lat, result.lon));
    addressCache.set(address, candidates);
    return candidates;
  });
  geocodeQueue = task.then(() => undefined, () => undefined);
  return task;
}

function direction(step) {
  const type = step.maneuver?.type;
  const modifier = step.maneuver?.modifier;
  const turns = {
    'left': 'rẽ trái', 'slight left': 'chếch trái', 'sharp left': 'rẽ gắt trái',
    'right': 'rẽ phải', 'slight right': 'chếch phải', 'sharp right': 'rẽ gắt phải',
    'straight': 'đi thẳng', 'uturn': 'quay đầu',
  };
  let action;
  if (type === 'depart') action = 'Xuất phát';
  else if (type === 'arrive') action = 'Đến điểm dừng';
  else if (type === 'roundabout' || type === 'rotary') action = 'Đi vào vòng xoay';
  else if (type === 'merge') action = 'Nhập làn';
  else if (type === 'fork') action = 'Tại ngã rẽ, ' + (turns[modifier] || 'tiếp tục');
  else action = turns[modifier] || 'Tiếp tục';
  const road = step.name ? ` vào ${step.name}` : '';
  const distance = Number.isFinite(step.distance) && step.distance > 0
    ? ` (${step.distance >= 1000 ? `${(step.distance / 1000).toFixed(1)} km` : `${Math.round(step.distance)} m`})` : '';
  return `${action}${road}${distance}`;
}

function formatTime(value) {
  if (!value) return 'Chưa có';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('vi-VN');
}

export default function Tracking() {
  const [routes, setRoutes] = useState([]);
  const [routeId, setRouteId] = useState('');
  const [busId, setBusId] = useState('');
  const [busSearch, setBusSearch] = useState('');
  const [stops, setStops] = useState([]);
  const [path, setPath] = useState([]);
  const [steps, setSteps] = useState([]);
  const [summary, setSummary] = useState(null);
  const [buses, setBuses] = useState([]);
  const [busesLoading, setBusesLoading] = useState(false);
  const [routesError, setRoutesError] = useState('');
  const [routeError, setRouteError] = useState('');
  const [busError, setBusError] = useState('');
  const [warnings, setWarnings] = useState([]);
  const [suggestions, setSuggestions] = useState({});
  const [suggestionErrors, setSuggestionErrors] = useState({});
  const [choices, setChoices] = useState({});
  const [routesLoading, setRoutesLoading] = useState(true);
  const [routeLoading, setRouteLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  const selectedRoute = useMemo(() => routes.find(route => route.route_id === routeId), [routes, routeId]);
  const entries = useMemo(() => [
    ...(selectedRoute?.start_point ? [{ key: 'start', label: 'Điểm bắt đầu', address: selectedRoute.start_point }] : []),
    ...stops.map((stop, index) => ({
      key: `stop:${stop.stop_id}`, label: `Trạm ${index + 1}: ${stop.stop_name || stop.stop_id}`,
      address: stop.address, lat: stop.latitude, lng: stop.longitude,
    })),
    ...(selectedRoute?.end_point ? [{ key: 'end', label: 'Điểm kết thúc', address: selectedRoute.end_point }] : []),
  ], [selectedRoute, stops]);
  const points = useMemo(() => entries.map(entry => {
    const selected = suggestions[entry.key]?.[choices[entry.key]];
    const point = coordinates(entry.lat, entry.lng) || (selected && coordinates(selected.lat, selected.lon));
    return point ? { ...point, label: entry.label, address: entry.address } : null;
  }).filter(Boolean), [entries, suggestions, choices]);

  useEffect(() => {
    let active = true;
    setRoutesLoading(true);
    setRoutesError('');
    routeAPI.getAll().then(response => {
      if (!Array.isArray(response.data)) throw new Error('Dữ liệu tuyến không hợp lệ');
      if (active) {
        setRoutes(response.data);
        setRouteId(previous => response.data.some(route => route.route_id === previous) ? previous : (response.data[0]?.route_id || ''));
      }
    }).catch(error => {
      console.error('Không thể tải tuyến xe:', error);
      if (active) setRoutesError('Không thể tải danh sách tuyến xe.');
    }).finally(() => { if (active) setRoutesLoading(false); });
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    let active = true;
    setStops([]);
    setSuggestions({});
    setSuggestionErrors({});
    setChoices({});
    setRouteError('');
    if (!routeId || !selectedRoute) { setRouteLoading(false); return () => { active = false; }; }
    setRouteLoading(true);
    const isActive = () => active;
    const load = async () => {
      try {
        const response = await routeAPI.getRouteStops(routeId);
        if (!Array.isArray(response.data)) throw new Error('Dữ liệu trạm không hợp lệ');
        if (!active) return;
        setStops(response.data);
        const entries = [
          ...(selectedRoute.start_point ? [{ key: 'start', address: selectedRoute.start_point }] : []),
          ...response.data.map(stop => ({
            key: `stop:${stop.stop_id}`,
            address: stop.address,
            lat: stop.latitude,
            lng: stop.longitude,
          })),
          ...(selectedRoute.end_point ? [{ key: 'end', address: selectedRoute.end_point }] : []),
        ];
        for (const entry of entries) {
          if (!coordinates(entry.lat, entry.lng) && entry.address) {
            try {
              const results = await resolveAddress(entry.address, isActive);
              if (!active) return;
              setSuggestions(previous => ({ ...previous, [entry.key]: results }));
              if (results.length) {
                setChoices(previous => ({ ...previous, [entry.key]: previous[entry.key] ?? 0 }));
              }
            } catch (error) {
              console.error('Không thể tìm tọa độ:', error);
              if (active) setSuggestionErrors(previous => ({ ...previous, [entry.key]: true }));
            }
          }
        }
      } catch (error) {
        console.error('Không thể tải trạm của tuyến:', error);
        if (active) setRouteError('Không thể tải các trạm của tuyến. Vui lòng thử lại.');
      } finally {
        if (active) setRouteLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [routeId, selectedRoute]);

  useEffect(() => {
    let active = true;
    setPath([]);
    setSteps([]);
    setSummary(null);
    const missing = entries.filter(entry => !points.some(point => point.label === entry.label));
    const notices = missing.length ? [`Chưa xác nhận tọa độ: ${missing.map(entry => entry.label).join(', ')}. Đường đi hiện chỉ gồm các điểm đã xác định vị trí.`] : [];
    if (!selectedRoute || routeLoading) {
      setWarnings(notices);
      return () => { active = false; };
    }
    if (points.length < 2) {
      setWarnings([...notices, 'Cần ít nhất hai điểm có tọa độ để hiển thị đường đi.']);
      return () => { active = false; };
    }
    createRoute({ origin: points[0], destination: points[points.length - 1],
      waypoints: points.slice(1, -1), includeSteps: true,
    }).then(result => {
      if (!active) return;
      if (!result.success) throw new Error(result.error);
      setPath(result.coordinates);
      setSteps(result.steps);
      setSummary({ distance: result.distance, duration: result.duration });
      setWarnings(notices);
    }).catch(error => {
      console.error('Không thể tính đường đi:', error);
      if (!active) return;
      setPath(points.map(point => [point.lat, point.lng]));
      setWarnings([...notices, 'Không thể tải chỉ đường OSRM; bản đồ chỉ nối thẳng các điểm, không phải đường đi thực tế.']);
    });
    return () => { active = false; };
  }, [selectedRoute, entries, points, routeLoading]);

  useEffect(() => {
    let active = true;
    let timer;
    setBuses([]);
    setBusId('');
    setBusSearch('');
    setBusError('');
    setBusesLoading(Boolean(routeId));
    if (!routeId) return () => { active = false; };
    const load = async () => {
      try {
        const response = await axiosClient.get('/vehicle/tracking', { params: { route_id: routeId } });
        if (!Array.isArray(response.data)) throw new Error('Dữ liệu xe không hợp lệ');
        if (active) {
          setBuses(response.data);
          setBusId(previous => response.data.some(bus => bus.bus_id === previous) ? previous : '');
          setBusError('');
        }
      } catch (error) {
        console.error('Không thể tải vị trí xe:', error);
        if (active) setBusError('Không thể cập nhật xe. Vị trí đang hiển thị có thể đã cũ.');
      } finally {
        if (active) {
          setBusesLoading(false);
          timer = setTimeout(load, 15000);
        }
      }
    };
    load();
    return () => { active = false; clearTimeout(timer); };
  }, [routeId, revision]);

  const filteredBuses = useMemo(() => buses.filter(bus =>
    `${bus.bus_id} ${bus.license_plate || ''}`.toLowerCase().includes(busSearch.trim().toLowerCase())
  ), [buses, busSearch]);
  const visibleBuses = useMemo(() => busId ? filteredBuses.filter(bus => bus.bus_id === busId) : filteredBuses, [filteredBuses, busId]);

  return (
    <div className="tracking-page">
      <div className="tracking-map">
        <TrackingMap points={points} path={path} buses={visibleBuses} selectedBusId={busId} />
      </div>
      <section className="tracking-panel">
        <h2>Theo dõi xe buýt</h2>
        <label htmlFor="tracking-route">Chọn tuyến</label>
        <select id="tracking-route" value={routeId} onChange={event => setRouteId(event.target.value)} disabled={routesLoading}>
          <option value="">Chọn tuyến</option>
          {routes.map(route => <option key={route.route_id} value={route.route_id}>{route.route_name || route.route_id} ({route.route_id})</option>)}
        </select>
        <button type="button" onClick={() => setRevision(value => value + 1)}>Tải lại</button>
        {routesLoading && <p role="status">Đang tải tuyến xe...</p>}
        {routesError && <p role="alert">{routesError}</p>}
        {!routesLoading && !routesError && !routes.length && <p>Chưa có tuyến xe.</p>}
        {selectedRoute && <>
          <h3>{selectedRoute.route_name || selectedRoute.route_id}</h3>
          <p>Điểm đầu: {selectedRoute.start_point || 'Chưa có'}<br />Điểm cuối: {selectedRoute.end_point || 'Chưa có'}</p>
          <label htmlFor="tracking-search">Tìm mã xe hoặc biển số</label>
          <input id="tracking-search" value={busSearch} onChange={event => { setBusSearch(event.target.value); setBusId(''); }} />
          <label htmlFor="tracking-bus">Xe theo tuyến</label>
          <select id="tracking-bus" value={busId} onChange={event => setBusId(event.target.value)}>
            <option value="">Tất cả xe liên quan</option>
            {filteredBuses.map(bus => <option key={bus.bus_id} value={bus.bus_id}>{bus.bus_id} {bus.license_plate ? `— ${bus.license_plate}` : ''}</option>)}
          </select>
          {busError && <p role="alert">{busError}</p>}
          {busesLoading && <p role="status">Đang tải xe...</p>}
          {!busesLoading && !buses.length && !busError && <p>Không có xe mặc định hoặc lịch xe hôm nay cho tuyến này.</p>}
          {!busesLoading && buses.length > 0 && !filteredBuses.length && <p>Không tìm thấy xe phù hợp.</p>}
          {visibleBuses.map(bus => <div className="tracking-bus" key={bus.bus_id}>
            <strong>{bus.bus_id} {bus.license_plate && `— ${bus.license_plate}`}</strong>
            <div>{bus.default_route_id === routeId ? 'Tuyến mặc định' : 'Lịch hôm nay'}{bus.scheduled_today && bus.default_route_id === routeId ? ' · Có lịch hôm nay' : ''}</div>
            <div>Trạng thái: {bus.departure_status || bus.status || 'Chưa có'}</div>
            <div>Vị trí: {coordinates(bus.latitude, bus.longitude) ? `${bus.latitude}, ${bus.longitude}` : (bus.vi_tri_text || 'Chưa có tọa độ')}</div>
            <div>Cập nhật vị trí: {formatTime(bus.location_time)}</div>
          </div>)}
          <p className="tracking-note">Vị trí là bản ghi mới nhất, không phải mô phỏng; kiểm tra thời gian cập nhật để biết dữ liệu còn mới hay không.</p>
          <h3>Các trạm theo thứ tự</h3>
          {routeLoading && <p role="status">Đang tìm vị trí gợi ý...</p>}
          {routeError && <p role="alert">{routeError}</p>}
          {warnings.map(warning => <p role="status" key={warning} className="tracking-warning">{warning}</p>)}
          {stops.length ? <ol>{stops.map(stop => <li key={stop.stop_id}>{stop.stop_name || stop.stop_id}{stop.address && <div>{stop.address}</div>}</li>)}</ol> : !routeLoading && !routeError && <p>Tuyến chưa có trạm.</p>}
          {entries.filter(entry => !coordinates(entry.lat, entry.lng)).map(entry => (
            <div key={entry.key}>
              <label htmlFor={`tracking-location-${entry.key}`}>{entry.label}: vị trí gợi ý</label>
              {suggestions[entry.key]?.length ? (
                <select id={`tracking-location-${entry.key}`} value={choices[entry.key] ?? ''} onChange={event => setChoices(previous => ({ ...previous, [entry.key]: event.target.value }))}>
                  <option value="">Chưa xác nhận</option>
                  {suggestions[entry.key].map((candidate, index) => <option key={`${candidate.lat},${candidate.lon}`} value={index}>{candidate.display_name || `${candidate.lat}, ${candidate.lon}`}</option>)}
                </select>
              ) : <p>{suggestionErrors[entry.key] ? 'Không thể tải gợi ý vị trí; hãy thử tải lại.' :
                routeLoading && entry.address ? 'Đang tìm gợi ý...' : 'Không có gợi ý; hãy cập nhật địa chỉ của tuyến hoặc tọa độ trạm.'}</p>}
            </div>
          ))}
          {summary && <p>Quãng đường: {(summary.distance / 1000).toFixed(2)} km · Thời gian ước tính: {Math.round(summary.duration / 60)} phút</p>}
          {steps.length > 0 && <><h3>Chỉ đường</h3><ol>{steps.map((step, index) => <li key={index}>{direction(step)}</li>)}</ol></>}
        </>}
      </section>
    </div>
  );
}

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

function popup(label, detail) {
  const element = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = label;
  element.append(title);
  if (detail) element.append(document.createElement('br'), document.createTextNode(detail));
  return element;
}

function icon(color, text) {
  return L.divIcon({
    className: 'tracking-map-icon',
    html: `<span style="display:block;width:24px;height:24px;border-radius:50%;background:${color};border:2px solid white;color:white;text-align:center;line-height:24px;font-weight:bold">${text}</span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

export default function TrackingMap({ points, path, buses, selectedBusId }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const routeLayers = useRef(null);
  const busLayers = useRef(null);
  const focusedBus = useRef('');

  useEffect(() => {
    const map = L.map(containerRef.current).setView([10.7500452, 106.6622499], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors', maxZoom: 19,
    }).addTo(map);
    mapRef.current = map;
    routeLayers.current = L.layerGroup().addTo(map);
    busLayers.current = L.layerGroup().addTo(map);
    return () => { map.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layers = routeLayers.current;
    if (!map || !layers) return;
    layers.clearLayers();
    if (path.length > 1) L.polyline(path, { color: '#2563eb', weight: 5 }).addTo(layers);
    points.forEach((point, index) => {
      L.marker([point.lat, point.lng], { icon: icon('#d97706', String(index + 1)) })
        .bindPopup(popup(point.label, point.address)).addTo(layers);
    });
    const bounds = path.length ? path : points.map(point => [point.lat, point.lng]);
    if (bounds.length > 1) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 16 });
    else if (bounds.length === 1) map.setView(bounds[0], 15);
  }, [points, path]);

  useEffect(() => {
    const layers = busLayers.current;
    if (!layers) return;
    layers.clearLayers();
    buses.forEach(bus => {
      if (bus.latitude == null || bus.longitude == null) return;
      const lat = Number(bus.latitude);
      const lng = Number(bus.longitude);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) return;
      L.marker([lat, lng], { icon: icon('#16a34a', 'X') })
        .bindPopup(popup(`Xe ${bus.bus_id}`, bus.license_plate || '')).addTo(layers);
    });
    if (!selectedBusId) focusedBus.current = '';
    const selected = buses.find(bus => bus.bus_id === selectedBusId);
    if (selected && focusedBus.current !== selectedBusId && selected.latitude != null && selected.longitude != null) {
      const lat = Number(selected.latitude);
      const lng = Number(selected.longitude);
      if (Number.isFinite(lat) && lat >= -90 && lat <= 90 && Number.isFinite(lng) && lng >= -180 && lng <= 180) {
        mapRef.current.setView([lat, lng], 15);
        focusedBus.current = selectedBusId;
      }
    }
  }, [buses, selectedBusId]);

  return <div ref={containerRef} className="tracking-map-canvas" aria-label="Bản đồ tuyến xe buýt" />;
}

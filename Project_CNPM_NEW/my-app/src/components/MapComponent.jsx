import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { createRoute } from "../api/OpenStreetMap";

const isValidCoord = (coord) => {
  if ((coord?.lat ?? coord?.latitude) == null || (coord?.lng ?? coord?.longitude) == null) return false;
  const lat = Number(coord?.lat ?? coord?.latitude);
  const lng = Number(coord?.lng ?? coord?.longitude);
  return Number.isFinite(lat) && Number.isFinite(lng);
};

const normalizeCoord = (coord) => ({
  ...coord,
  lat: Number(coord.lat ?? coord.latitude),
  lng: Number(coord.lng ?? coord.longitude),
});

const markerIcon = (color) =>
  L.divIcon({
    className: "osm-marker",
    html: `<span style="display:block;width:18px;height:18px;border-radius:50%;background:${color};border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,.35)"></span>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });

const MapComponent = ({ positionCurrent = { start: null, end: null }, stops = [], onMapClick }) => {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef([]);
  const routeRef = useRef(null);
  const onMapClickRef = useRef(onMapClick);
  const [chooseMapLocation, setChooseMapLocation] = useState(null);
  const [routeError, setRouteError] = useState("");

  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  const validStops = useMemo(
    () => stops.filter(isValidCoord).map(normalizeCoord),
    [stops]
  );

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      zoomControl: false,
      attributionControl: true,
    }).setView([10.7500452, 106.6622499], 15);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    map.on("click", (event) => {
      const location = {
        lat: event.latlng.lat,
        lng: event.latlng.lng,
        name: "Vị trí đã chọn",
      };
      setChooseMapLocation(location);
      onMapClickRef.current?.(location);
    });

    mapRef.current = map;
    return () => {
      map.off();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];

    const addMarker = (point, color, title) => {
      const marker = L.marker([point.lat, point.lng], {
        icon: markerIcon(color),
      }).addTo(map);
      const popup = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = title;
      popup.append(name, document.createElement("br"), document.createTextNode(`${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`));
      marker.bindPopup(popup);
      markersRef.current.push(marker);
    };

    if (isValidCoord(positionCurrent.start)) {
      addMarker(normalizeCoord(positionCurrent.start), "#22c55e", "Điểm bắt đầu");
    }
    if (isValidCoord(positionCurrent.end)) {
      addMarker(normalizeCoord(positionCurrent.end), "#111827", "Điểm kết thúc");
    }
    validStops.forEach((stop, index) =>
      addMarker(stop, "#eab308", stop.stop_name || `Trạm ${index + 1}`)
    );
    if (chooseMapLocation) {
      addMarker(chooseMapLocation, "#2563eb", "Vị trí đã chọn");
    }

    if (routeRef.current) {
      routeRef.current.remove();
      routeRef.current = null;
    }

    const points = [];
    if (isValidCoord(positionCurrent.start)) points.push(normalizeCoord(positionCurrent.start));
    points.push(...validStops);
    if (isValidCoord(positionCurrent.end)) points.push(normalizeCoord(positionCurrent.end));

    let active = true;
    if (points.length >= 2) {
      setRouteError("");
      createRoute({
        origin: points[0],
        destination: points[points.length - 1],
        waypoints: points.slice(1, -1),
      }).then((result) => {
        if (!active || !mapRef.current) return;
        const coordinates =
          result.success ? result.coordinates : points.map((point) => [point.lat, point.lng]);
        if (!result.success) setRouteError(result.error);
        routeRef.current = L.polyline(coordinates, {
          color: "#2563eb",
          weight: 5,
          opacity: 0.85,
        }).addTo(mapRef.current);
        mapRef.current.fitBounds(routeRef.current.getBounds(), { padding: [30, 30] });
      }).catch((error) => {
        console.error("Không thể tính đường đi:", error);
        if (!active || !mapRef.current) return;
        setRouteError("Không thể tải đường đi thực tế; đang hiển thị đường nối các điểm.");
        routeRef.current = L.polyline(points.map((point) => [point.lat, point.lng]), {
          color: "#2563eb",
          weight: 5,
          opacity: 0.85,
        }).addTo(mapRef.current);
        mapRef.current.fitBounds(routeRef.current.getBounds(), { padding: [30, 30] });
      });
    } else if (points.length === 1) {
      setRouteError("");
      map.setView([points[0].lat, points[0].lng], 16);
    } else {
      setRouteError("");
    }
    return () => {
      active = false;
    };
  }, [positionCurrent.start, positionCurrent.end, validStops, chooseMapLocation]);

  const locateMe = () => {
    if (!navigator.geolocation) {
      alert("Trình duyệt không hỗ trợ Geolocation.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const point = [pos.coords.latitude, pos.coords.longitude];
        mapRef.current?.setView(point, 16);
        L.marker(point, { icon: markerIcon("#2563eb") })
          .addTo(mapRef.current)
          .bindPopup("Vị trí của bạn")
          .openPopup();
      },
      () => alert("Không thể lấy vị trí"),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  return (
    <div style={{ width: "100%", height: "100%", position: "relative" }}>
      <div style={{ position: "absolute", right: 10, top: 10, zIndex: 1000, display: "flex", flexDirection: "column", gap: 6 }}>
        <button type="button" aria-label="Locate me" onClick={locateMe} style={{ width: 44, height: 36, border: "none", borderRadius: 4, background: "#fff", boxShadow: "0 1px 4px rgba(0,0,0,.2)", cursor: "pointer" }}>
          <i className="fa-solid fa-location-dot"></i>
        </button>
        <button type="button" aria-label="Zoom in" onClick={() => mapRef.current?.zoomIn()} style={{ width: 44, height: 36, border: "none", borderRadius: 4, background: "#fff" }}>+</button>
        <button type="button" aria-label="Zoom out" onClick={() => mapRef.current?.zoomOut()} style={{ width: 44, height: 36, border: "none", borderRadius: 4, background: "#fff" }}>−</button>
      </div>
      {routeError && (
        <div role="status" style={{ position: "absolute", left: 10, top: 10, zIndex: 1000, maxWidth: "70%", padding: 8, background: "#fff7ed", color: "#9a3412", borderRadius: 4 }}>
          {routeError}
        </div>
      )}
      <div ref={containerRef} style={{ width: "100%", height: "100%" }} />
    </div>
  );
};

export default MapComponent;

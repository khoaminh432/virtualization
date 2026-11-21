export async function searchAddress(input) {
  if (!input || input.trim().length < 2) return [];

  const params = new URLSearchParams({
    q: input.trim(),
    format: "json",
    addressdetails: "1",
    limit: "5",
    "accept-language": "vi",
    countrycodes: "vn",
  });

  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`Nominatim error: ${response.status}`);
  return response.json();
}

export async function createRoute({ origin, destination, waypoints = [], includeSteps = false }) {
  const points = [origin, ...waypoints, destination].filter(
    (point) => point?.lat != null && point?.lng != null
  );
  if (points.length < 2) return { success: false, error: "Thiếu điểm đường đi" };

  const coordinates = points
    .map((point) => `${point.lng},${point.lat}`)
    .join(";");
  const response = await fetch(
    `https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=full&geometries=geojson${includeSteps ? "&steps=true" : ""}`
  );
  if (!response.ok) return { success: false, error: `OSRM error: ${response.status}` };

  const data = await response.json();
  if (data.code !== "Ok" || !data.routes?.length) {
    return { success: false, error: "Không tìm thấy đường đi" };
  }

  return {
    success: true,
    coordinates: data.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    distance: data.routes[0].distance,
    duration: data.routes[0].duration,
    ...(includeSteps ? { steps: (data.routes[0].legs || []).flatMap(leg => leg.steps || []) } : {}),
  };
}

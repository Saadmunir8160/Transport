export interface Pt {
  lat: number;
  lng: number;
}

export interface Projection {
  toXY: (p: Pt) => { x: number; y: number };
  /** inverse of toXY - for turning a click on the map into coordinates */
  toLatLng: (x: number, y: number) => Pt;
  /** pixels per degree of latitude */
  scale: number;
}

/**
 * Fits a set of points into a width × height box with padding using an
 * equirectangular projection corrected by cos(latitude) - accurate enough at
 * the scale of a city or of AJK (a few hundred km) and trivial to compute.
 * A single point (or a tiny spread) is shown with a minimum span so the map
 * does not zoom in infinitely.
 */
export function fitProjection(points: readonly Pt[], width: number, height: number, padding = 40, minSpanDeg = 0.02): Projection {
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  let minLat = Math.min(...lats);
  let maxLat = Math.max(...lats);
  let minLng = Math.min(...lngs);
  let maxLng = Math.max(...lngs);
  if (!points.length) {
    minLat = maxLat = 34.37;
    minLng = maxLng = 73.47;
  }
  const midLat = (minLat + maxLat) / 2;
  const midLng = (minLng + maxLng) / 2;
  const k = Math.cos((midLat * Math.PI) / 180);
  const spanLat = Math.max(maxLat - minLat, minSpanDeg);
  const spanLng = Math.max((maxLng - minLng) * k, minSpanDeg * k);
  const scale = Math.min((width - 2 * padding) / spanLng, (height - 2 * padding) / spanLat);
  const cx = width / 2;
  const cy = height / 2;
  return {
    scale,
    toXY: (p) => ({ x: cx + (p.lng - midLng) * k * scale, y: cy - (p.lat - midLat) * scale }),
    toLatLng: (x, y) => ({ lat: midLat - (y - cy) / scale, lng: midLng + (x - cx) / (k * scale) }),
  };
}

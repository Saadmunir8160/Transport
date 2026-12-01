import type { LatLng } from '@azadmove/shared';
import { RouteMap, type RouteMapProps } from '@azadmove/ui';

export interface LiveMapProps extends RouteMapProps {
  /** road-shaped line from the Routes API; when absent the Dijkstra path is drawn */
  shape?: readonly LatLng[] | null;
  /** called when the camera stops moving, with the map centre (map-pin picking); Android only */
  onCameraIdle?: (center: LatLng, byUser: boolean) => void;
  /** change this number to frame `fit` again even if it did not change (a "recenter" button) */
  recenterKey?: number;
}

/**
 * Map used by every screen. This file is the non-Android version (used by the
 * development web preview): our own schematic map of the AJK road network.
 * Android loads LiveMap.native.tsx: a real OpenStreetMap street map (MapLibre).
 */
export function LiveMap({ shape, route, onCameraIdle: _idle, recenterKey: _rk, ...rest }: LiveMapProps) {
  return <RouteMap {...rest} route={shape?.length ? shape : route} />;
}

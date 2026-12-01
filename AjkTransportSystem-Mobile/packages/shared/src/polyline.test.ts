import { describe, expect, it } from 'vitest';
import { decodePolyline, encodePolyline } from './polyline';

describe('polyline', () => {
  it("decodes Google's documented example", () => {
    const pts = decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
    expect(pts).toEqual([
      { lat: 38.5, lng: -120.2 },
      { lat: 40.7, lng: -120.95 },
      { lat: 43.252, lng: -126.453 },
    ]);
  });

  it('round-trips AJK coordinates', () => {
    const path = [
      { lat: 34.3742, lng: 73.4765 },
      { lat: 34.3605, lng: 73.4585 },
      { lat: 33.1478, lng: 73.7519 },
    ];
    expect(decodePolyline(encodePolyline(path))).toEqual(path);
  });

  it('handles an empty string', () => {
    expect(decodePolyline('')).toEqual([]);
  });
});

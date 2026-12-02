import { useEffect, useRef, useState } from 'react';

const GLIDE_MS = 900;

/**
 * Glides between real GPS fixes (900 ms) instead of jumping, and never moves
 * past the last real fix.
 */
export function useGlide(lat: number, lng: number) {
  const [pos, setPos] = useState({ lat, lng });
  const from = useRef(pos);
  useEffect(() => {
    const a = from.current;
    const started = Date.now();
    let raf = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - started) / GLIDE_MS);
      const next = { lat: a.lat + (lat - a.lat) * t, lng: a.lng + (lng - a.lng) * t };
      from.current = next;
      setPos(next);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [lat, lng]);
  return pos;
}

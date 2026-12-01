import Svg, { Circle, Path, Rect } from 'react-native-svg';

/**
 * Map marker shapes drawn as vectors (no images): a teardrop location pin
 * and a top-down car. Both take theme colours from the caller so they work
 * on the light and dark map styles.
 */
export function MapPin({
  size = 34,
  fill,
  ring,
  dot,
}: {
  size?: number;
  fill: string;
  ring: string;
  dot: string;
}) {
  return (
    <Svg width={size} height={size * 1.25} viewBox="0 0 32 40">
      <Path
        d="M16 39C16 39 3 24.6 3 15.5 3 8 8.8 2 16 2s13 6 13 13.5C29 24.6 16 39 16 39z"
        fill={fill}
        stroke={ring}
        strokeWidth={2.2}
      />
      <Circle cx={16} cy={15.5} r={5.2} fill={dot} />
    </Svg>
  );
}

/** A car seen from above, pointing up; rotate the wrapper by the heading. */
export function CarTop({
  size = 34,
  body,
  glass,
  ring,
}: {
  size?: number;
  body: string;
  glass: string;
  ring: string;
}) {
  return (
    <Svg width={size * 0.6} height={size} viewBox="0 0 24 40">
      <Rect x={2} y={2} width={20} height={36} rx={7} fill={body} stroke={ring} strokeWidth={2} />
      {/* windscreen, roof and rear window */}
      <Path d="M5.5 12.5c4-2.4 9-2.4 13 0l-1.2 5H6.7z" fill={glass} />
      <Rect x={6.5} y={18.5} width={11} height={9} rx={2} fill={body} opacity={0.85} />
      <Path d="M6.7 29h10.6l1 3.2c-4 1.6-8.6 1.6-12.6 0z" fill={glass} />
      {/* headlights */}
      <Rect x={5} y={3.5} width={4} height={2.2} rx={1} fill={glass} />
      <Rect x={15} y={3.5} width={4} height={2.2} rx={1} fill={glass} />
    </Svg>
  );
}

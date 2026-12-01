// AZAD MOVE icon set. Drawn on a 24×24 grid, 1.75 px stroke, round caps and
// joins. Each icon is a list of shapes; `fill: true` marks small solid dots.
// `directional` icons point "forward" and are mirrored in Urdu (RTL).

export interface IconShape {
  d: string;
  fill?: boolean;
}

export interface IconDef {
  shapes: IconShape[];
  directional?: boolean;
}

const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`;

export const iconPaths = {
  back: { shapes: [{ d: 'M19 12H5.5' }, { d: 'M11 5.5L4.5 12l6.5 6.5' }], directional: true },
  forward: { shapes: [{ d: 'M5 12h13.5' }, { d: 'M13 5.5l6.5 6.5-6.5 6.5' }], directional: true },
  chevron: { shapes: [{ d: 'M9.5 5.5L16 12l-6.5 6.5' }], directional: true },
  close: { shapes: [{ d: 'M6.5 6.5l11 11' }, { d: 'M17.5 6.5l-11 11' }] },
  menu: { shapes: [{ d: 'M4.5 7h15' }, { d: 'M4.5 12h15' }, { d: 'M4.5 17h15' }] },
  check: { shapes: [{ d: 'M5 12.5l4.5 4.5L19 7.5' }] },
  plus: { shapes: [{ d: 'M12 5.5v13' }, { d: 'M5.5 12h13' }] },
  minus: { shapes: [{ d: 'M5.5 12h13' }] },

  pickup: { shapes: [{ d: circle(12, 12, 7) }, { d: circle(12, 12, 2.4), fill: true }] },
  dropoff: { shapes: [{ d: 'M6.5 21V4' }, { d: 'M6.5 4.5h10.5l-2.3 3.6 2.3 3.6H6.5' }] },
  pin: {
    shapes: [
      { d: 'M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z' },
      { d: circle(12, 10, 2.2) },
    ],
  },
  locate: {
    shapes: [
      { d: circle(12, 12, 6.5) },
      { d: circle(12, 12, 2), fill: true },
      { d: 'M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3' },
    ],
  },
  navigate: { shapes: [{ d: 'M12 3l7 17-7-4-7 4z' }] },
  route: {
    shapes: [
      { d: 'M5 19.5c3.6 0 5-1.8 5-4.3S11.6 11 15 11s4-1.9 4-4.5' },
      { d: circle(5, 19.5, 1.6), fill: true },
      { d: circle(19, 4.6, 1.6) },
    ],
  },
  ridge: { shapes: [{ d: 'M2.5 18.5l5.5-8.5 3.6 4.8 3.2-4.8 6.7 8.5' }, { d: 'M4 21.5h16' }] },
  search: { shapes: [{ d: circle(11, 11, 6.5) }, { d: 'M16 16l4.5 4.5' }] },

  bike: {
    shapes: [
      { d: circle(5.8, 16.5, 3) },
      { d: circle(18.2, 16.5, 3) },
      { d: 'M5.8 16.5l3.7-6h5.2l3.5 6' },
      { d: 'M9.5 10.5L8.3 7.5H6.5' },
      { d: 'M14.7 10.5l1.6-3.3h2.2' },
    ],
  },
  rickshaw: {
    shapes: [
      { d: 'M4 15.5V8.5a3 3 0 0 1 3-3h7.5l4.5 6.2v3.8' },
      { d: 'M14.5 5.5v6.2H19' },
      { d: circle(7, 17.2, 2) },
      { d: circle(17, 17.2, 2) },
      { d: 'M9 17.2h6' },
    ],
  },
  car: {
    shapes: [
      { d: 'M3.5 16v-3.4l2-4.6A2 2 0 0 1 7.3 6.8h9.4a2 2 0 0 1 1.8 1.2l2 4.6V16' },
      { d: 'M3.5 16h17' },
      { d: 'M5.5 12.6h13' },
      { d: circle(7.5, 17.2, 1.7) },
      { d: circle(16.5, 17.2, 1.7) },
    ],
  },
  carAc: {
    shapes: [
      { d: 'M3.5 17v-3.4l2-4.6A2 2 0 0 1 7.3 7.8h6.2' },
      { d: 'M20.5 13.6V17H3.5' },
      { d: 'M5.5 13.6h15' },
      { d: circle(7.5, 18.2, 1.7) },
      { d: circle(16.5, 18.2, 1.7) },
      { d: 'M18.5 2.5v6M15.9 4l5.2 3M15.9 7l5.2-3' },
    ],
  },

  clock: { shapes: [{ d: circle(12, 12, 8.5) }, { d: 'M12 7.5V12l3 2' }] },
  cash: {
    shapes: [
      { d: 'M5 6.5h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z' },
      { d: circle(12, 12, 2.4) },
      { d: circle(6.6, 9.6, 0.9), fill: true },
      { d: circle(17.4, 14.4, 0.9), fill: true },
    ],
  },
  star: {
    shapes: [{ d: 'M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z' }],
  },
  shield: {
    shapes: [
      { d: 'M12 3l7 3v5.5c0 4.5-3 7.8-7 9.5-4-1.7-7-5-7-9.5V6z' },
      { d: 'M12 8v4.5' },
      { d: circle(12, 15.8, 0.9), fill: true },
    ],
  },
  user: {
    shapes: [{ d: circle(12, 8.5, 3.6) }, { d: 'M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5' }],
  },
  phone: {
    shapes: [
      {
        d: 'M6.6 3.5h2.9l1.5 4-2 1.3a10 10 0 0 0 5.2 5.2l1.3-2 4 1.5v2.9a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z',
      },
    ],
  },
  history: {
    shapes: [
      { d: 'M4.2 12a7.8 7.8 0 1 0 2.3-5.5L4.2 8.8' },
      { d: 'M4.2 4.5v4.3h4.3' },
      { d: 'M12 8v4.4l3 1.8' },
    ],
  },
  sliders: {
    shapes: [
      { d: 'M4 7h9M17 7h3M4 17h3M11 17h9' },
      { d: circle(15, 7, 2) },
      { d: circle(9, 17, 2) },
    ],
  },
  globe: {
    shapes: [
      { d: circle(12, 12, 8.5) },
      { d: 'M3.5 12h17' },
      { d: 'M12 3.5c2.4 2.6 3.5 5.4 3.5 8.5s-1.1 5.9-3.5 8.5c-2.4-2.6-3.5-5.4-3.5-8.5s1.1-5.9 3.5-8.5z' },
    ],
  },
  bell: { shapes: [{ d: 'M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z' }, { d: 'M10 20.5a2 2 0 0 0 4 0' }] },
  help: {
    shapes: [
      { d: circle(12, 12, 8.5) },
      { d: 'M9.6 9.6a2.5 2.5 0 1 1 3.9 2c-.9.6-1.5 1.1-1.5 2.1' },
      { d: circle(12, 16.6, 0.9), fill: true },
    ],
  },
  info: {
    shapes: [{ d: circle(12, 12, 8.5) }, { d: 'M12 11v5.2' }, { d: circle(12, 7.9, 0.9), fill: true }],
  },
  alert: {
    shapes: [
      { d: 'M12 4.2l8.7 15.1H3.3z' },
      { d: 'M12 10v4' },
      { d: circle(12, 16.6, 0.9), fill: true },
    ],
  },
  wifiOff: {
    shapes: [
      { d: 'M3.5 4l17 16' },
      { d: 'M8.6 16.4a5 5 0 0 1 6.3-.6' },
      { d: 'M5.2 12.8a10 10 0 0 1 4.9-2.6' },
      { d: 'M14.6 10.3a10 10 0 0 1 4.2 2.5' },
      { d: circle(12, 19.4, 0.9), fill: true },
    ],
  },
  home: {
    shapes: [
      { d: 'M4 11l8-6.5 8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z' },
      { d: 'M10 20.5v-5h4v5' },
    ],
  },
  logout: {
    shapes: [
      { d: 'M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4' },
      { d: 'M9.5 8L5.5 12l4 4' },
      { d: 'M5.5 12H15' },
    ],
    directional: true,
  },
  seat: {
    shapes: [
      { d: 'M6.5 13V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v7' },
      { d: 'M4.5 13h15v4a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z' },
    ],
  },
  swap: {
    shapes: [{ d: 'M8 4v16' }, { d: 'M4.5 7.5L8 4l3.5 3.5' }, { d: 'M16 20V4' }, { d: 'M12.5 16.5L16 20l3.5-3.5' }],
  },
  ticket: {
    shapes: [
      { d: 'M3.5 7.5a1.5 1.5 0 0 1 1.5-1.5h14a1.5 1.5 0 0 1 1.5 1.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5V14a2 2 0 0 0 0-4z' },
      { d: 'M14.5 6v2.5M14.5 11v2M14.5 15.5V18' },
    ],
  },
} satisfies Record<string, IconDef>;

export type IconName = keyof typeof iconPaths;
export const iconNames = Object.keys(iconPaths) as IconName[];

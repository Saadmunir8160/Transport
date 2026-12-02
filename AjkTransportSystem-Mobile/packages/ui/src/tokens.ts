// "Ridge & River" design tokens (ARCHITECTURE.md §14).
// Pure data - no React Native imports - so the admin dashboard can use the
// same values (it imports "@azadmove/ui/tokens").

export const palette = {
  forest900: '#0E2A20',
  forest800: '#133528',
  forest700: '#17402F',
  emerald600: '#178A5B',
  emerald500: '#1E9E6A',
  emerald300: '#7CCBA6',
  emerald100: '#DCEFE5',
  charcoal900: '#1B1E1D',
  charcoal700: '#353A38',
  stone500: '#7C827F',
  stone300: '#B9BCB6',
  stone200: '#E3E1DB',
  stone100: '#EFECE5',
  warmWhite: '#F6F4EF',
  paper: '#FFFDF9',
  amber500: '#D9912B',
  amber100: '#F7EBD8',
  red500: '#C2412D',
  red100: '#F6E1DC',
  night900: '#0B1712',
  night800: '#10201A',
  night700: '#16291F',
  night600: '#22352C',
  night500: '#2E4A3D',
  mist200: '#ECEAE4',
  mist400: '#9AA39F',

  // Daylight theme (reference image: clean white, forest green, emerald)
  pine900: '#0F4D34',
  pine800: '#125C3F',
  pine700: '#17704D',
  leaf500: '#22A06B',
  leaf100: '#E2F4EA',
  mint050: '#F3F8F5',
  ink900: '#14201B',
  ink500: '#515E58', // a shade darker so grey text also reads over the photo washes
  line200: '#E2EAE5',
  line300: '#C9D6CF',

  // Midnight theme (reference image: deep navy, neon emerald)
  navy950: '#060C17',
  navy900: '#0A1220',
  navy850: '#0E1828',
  navy800: '#121E31',
  navy700: '#1A2940',
  navy600: '#26385A',
  neon500: '#22E0A1',
  neon600: '#18C48B',
  neon900: '#0D3328',
  frost100: '#E9EFF7',
  frost400: '#8C9AB0',
} as const;

/** Semantic colours. Components only use these, never the palette directly. */
export interface ThemeColors {
  background: string;
  surface: string;
  surfaceSunken: string;
  surfaceRaised: string;
  text: string;
  textMuted: string;
  textOnPrimary: string;
  /** text on a danger fill, e.g. the unread count badge */
  textOnDanger: string;
  border: string;
  borderStrong: string;
  primary: string;
  primaryPressed: string;
  accent: string;
  accentSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  overlay: string;
  focus: string;
  contour: string;
  /** shadow colour for raised cards and sheets */
  shadow: string;
  /** our own road-network map (used when there is no Google key) */
  mapLand: string;
  mapRoad: string;
  mapLabel: string;
}

/**
 * Daylight: clean white and soft off-white, forest-green actions, emerald
 * highlights, dark charcoal text (reference image 1).
 */
export const lightColors: ThemeColors = {
  background: palette.mint050,
  surface: '#FFFFFF',
  surfaceSunken: '#EAF2EE',
  surfaceRaised: '#FFFFFF',
  text: palette.ink900,
  textMuted: palette.ink500,
  textOnPrimary: '#FFFFFF',
  textOnDanger: '#FFFFFF',
  border: palette.line200,
  borderStrong: palette.line300,
  primary: palette.pine800,
  primaryPressed: palette.pine900,
  accent: palette.leaf500,
  accentSoft: palette.leaf100,
  warning: '#94600A', // 5.0:1 on the page, 4.7:1 on warningSoft; the old #C9821F failed as text
  warningSoft: '#FBEFD9',
  danger: palette.red500,
  dangerSoft: palette.red100,
  overlay: 'rgba(15, 45, 32, 0.42)',
  focus: palette.leaf500,
  contour: palette.pine800,
  shadow: '#0F3324',
  mapLand: '#E8EFE9',
  mapRoad: '#FFFFFF',
  mapLabel: '#5E6B65',
};

/**
 * Midnight: deep navy layers, neon-emerald actions with dark text on them,
 * high-contrast light text (reference image 2). Used by both apps when the
 * user (or the phone) chooses dark.
 */
export const darkColors: ThemeColors = {
  background: palette.navy950,
  surface: palette.navy900,
  surfaceSunken: '#08101C',
  surfaceRaised: palette.navy850,
  text: palette.frost100,
  textMuted: palette.frost400,
  textOnPrimary: '#04140E',
  textOnDanger: '#1A0603', // white on the night coral is only 2.8:1
  border: palette.navy700,
  borderStrong: palette.navy600,
  primary: palette.neon500,
  primaryPressed: palette.neon600,
  accent: palette.neon500,
  accentSoft: palette.neon900,
  warning: '#F2B14C',
  warningSoft: '#3A2C12',
  danger: '#FF6B5B',
  dangerSoft: '#3D1A18',
  overlay: 'rgba(2, 6, 14, 0.66)',
  focus: palette.neon500,
  contour: palette.neon500,
  shadow: '#000000',
  mapLand: '#0C1626',
  mapRoad: '#1E2D47',
  mapLabel: '#7F8DA3',
};

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

export const radius = { sm: 8, md: 12, lg: 18, sheet: 26, pill: 999 } as const;

/**
 * Content column on wide windows (tablets, unfolded foldables, Android 16
 * large screens that ignore the portrait lock): forms and sheets stay a
 * readable width, centred, instead of stretching edge to edge.
 */
export const readableColumn = { width: '100%', maxWidth: 600, alignSelf: 'center' } as const;

export const motion = {
  // one easing curve everywhere ("settle")
  easing: [0.2, 0.8, 0.2, 1] as const,
  fast: 180,
  base: 240,
  sheet: 320,
} as const;

/** Font family names as registered by expo-font (keys of fontAssets). */
export const fontFamily = {
  // Headings at 500: hierarchy comes from size and colour, not heavy weight.
  display: 'BricolageGrotesque_500Medium',
  // Only for the AZAD MOVE wordmark (the logo), never for interface text.
  displayHeavy: 'BricolageGrotesque_800ExtraBold',
  body: 'InstrumentSans_400Regular',
  bodyMedium: 'InstrumentSans_500Medium',
  bodySemibold: 'InstrumentSans_600SemiBold',
  bodyBold: 'InstrumentSans_700Bold',
  urdu: 'NotoNastaliqUrdu_400Regular',
  urduMedium: 'NotoNastaliqUrdu_500Medium',
  urduBold: 'NotoNastaliqUrdu_700Bold',
} as const;

export type TextVariant =
  | 'display'
  | 'title'
  | 'heading'
  | 'body'
  | 'bodyStrong'
  | 'label'
  | 'caption'
  | 'overline';

interface VariantSpec {
  size: number;
  latin: keyof typeof fontFamily;
  urdu: keyof typeof fontFamily;
  letterSpacing?: number;
  upper?: boolean;
}

export const textVariants: Record<TextVariant, VariantSpec> = {
  // No negative tracking below 40 px; no uppercase labels (sentence case).
  display: { size: 32, latin: 'display', urdu: 'urduBold' },
  title: { size: 24, latin: 'display', urdu: 'urduBold' },
  heading: { size: 19, latin: 'display', urdu: 'urduBold' },
  body: { size: 15, latin: 'body', urdu: 'urdu' },
  bodyStrong: { size: 15, latin: 'bodySemibold', urdu: 'urduMedium' },
  label: { size: 14, latin: 'bodyMedium', urdu: 'urduMedium' },
  caption: { size: 12.5, latin: 'body', urdu: 'urdu' },
  overline: { size: 12.5, latin: 'bodyMedium', urdu: 'urduMedium' },
};

// Nastaliq needs far more vertical room than Latin; these are tuned so the
// descenders of words like "ہیں" are not clipped on Android.
export const lineHeightRatio = { latin: 1.32, urdu: 2.0 } as const;
/** Nastaliq looks smaller than Latin at the same size. */
export const urduSizeBoost = 1.06;

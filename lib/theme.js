// Design tokens: colors, fonts, spacing, radii, shadows, and timings
// (docs/FunRun-Tracker-Design-System.md). Screens only use these names.

export const colors = {
  // Backgrounds
  canvas: '#F6F7F4', // app background (soft off-white)
  surface: '#FFFFFF', // cards, sheets, inputs
  subtle: '#EEF1EC', // quiet fills: icon buttons, progress tracks
  border: '#E3E7E1', // borders and dividers

  // Text
  text: '#1E2B26', // main text (soft green-black)
  textSecondary: '#5C6B65', // supporting text
  textTertiary: '#8E9A95', // placeholders and hints only
  textOnBrand: '#FFFFFF', // text on the green button

  // Brand
  primary: '#367D66', // primary buttons, active tab, links
  primaryStrong: '#2B6553', // text on soft green; pressed state
  primarySoft: '#E4F0EA', // selected chips, tab indicator, success badge
  accent: '#E9976A', // warm peach, use sparingly
  accentSoft: '#FCEDE3', // date blocks, weather icon background

  // Status, each with a soft background
  warning: '#8F5E14',
  warningSoft: '#FBF0DC',
  danger: '#A8434B',
  dangerSoft: '#F9E6E7',
  info: '#3F689E',
  infoSoft: '#E7EEF8',

  // Not in the design doc; derived from the colors above.
  primarySoftPressed: '#D5E8DE', // pressed Secondary button
  dangerSoftPressed: '#F3D6D8', // pressed Danger button
  accentStrong: '#9A5428', // text on accentSoft (Accent badge)
  overlay: 'rgba(30, 43, 38, 0.32)', // dimmed background behind sheets
};

// Plus Jakarta Sans: one family per weight (phones ignore fontWeight for
// custom fonts).
export const fonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
};

// Text styles, used as `{ ...type.heading, color: colors.text }`.
export const type = {
  display: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.42 },
  title: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28, letterSpacing: -0.22 },
  heading: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 24, letterSpacing: -0.085 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  small: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
  overline: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.66,
    textTransform: 'uppercase',
  },
  numberXL: { fontFamily: fonts.extrabold, fontSize: 40, lineHeight: 44, letterSpacing: -0.8 },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  screen: 24, // side padding of every screen
  card: 16, // padding inside cards
};

export const radius = {
  sm: 10, // small controls
  md: 14, // buttons and inputs
  lg: 16, // rows and tiles
  xl: 20, // cards
  xxl: 24, // sheets and dialogs
  pill: 999, // badges and chips
};

// Two-layer soft shadows (boxShadow works on Android and the web).
export const shadow = {
  card: { boxShadow: '0px 1px 2px rgba(30, 43, 38, 0.04), 0px 8px 24px -6px rgba(30, 43, 38, 0.06)' },
  raised: { boxShadow: '0px 2px 4px rgba(30, 43, 38, 0.05), 0px 16px 32px -8px rgba(30, 43, 38, 0.10)' },
  sheet: { boxShadow: '0px -8px 32px rgba(30, 43, 38, 0.10)' },
};

export const sizes = {
  control: 52, // height of buttons and inputs
  chip: 36,
  iconButton: 40, // round back button
  icon: 24,
  iconSmall: 20,
  iconStroke: 1.8, // line icons (Lucide)
  sidebar: 248, // PC sidebar width
};

// Below this width: bottom tabs; from it up: left sidebar.
export const wideBreakpoint = 768;

// Widest a screen's content gets: lists and grids, and forms.
export const maxContentWidth = 1120;
export const maxFormWidth = 600;

// Animation timings (milliseconds).
export const motion = {
  press: 150, // button press, card hover
  tab: 250, // tab switch, segmented control, dialog
  screen: 300, // open a detail screen, bottom sheet
  enter: 280, // content fading up when it appears
};

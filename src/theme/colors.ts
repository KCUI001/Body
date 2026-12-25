export const colors = {
  // Core brand & primary action
  mint: '#12947F',
  mintSoft: '#E2F7F1',
  mintLine: '#9EE1CE',
  blue: '#315EED',
  blueStrong: '#244EC7',
  pale: '#EBF1FF',
  paleStrong: '#DCE7FF',
  stepPast: '#93B8FF',

  // Surfaces & borders
  bg: '#F4F6FA',
  surface: '#FFFFFF',
  surfaceSubtle: '#F8FAFD',
  border: '#E6EBF2',
  line: '#E6EBF2',
  cardBorder: 'rgba(24,35,59,0.05)',
  checkBorder: '#C9D2DE',
  backdrop: 'rgba(18,32,63,0.42)',

  // Text hierarchy
  ink: '#18233B',
  muted: '#616D83',
  onPrimary: '#FFFFFF',

  // Semantic feedback
  red: '#B53137',
  redSoft: '#FDEEEE',
  redBorder: '#F5C6C8',
  green: '#108064',
  greenSoft: '#E5F7F1',
  greenBorder: '#A6E3CE',
  amber: '#B85C14',
  amberSoft: '#FFF3E6',
  amberBorder: '#F5D2B0',

  // Member badge & dark anchored popover
  badgeMintText: '#08796B',
  badgeMintBg: '#E3F8F4',
  badgeMintBorder: '#65C6B9',
  popoverBg: '#1E2229',
  popoverBorder: '#383E47',
  popoverMuted: '#C0C6D0',
  popoverAccent: '#70E6D4',
  popoverOwnerBorder: '#348B82',
  popoverAlert: '#FFB4AB',

  // Domain accents (habits, nutrients & charts)
  habitWater: '#3383EE',
  habitWaterSoft: '#E8F3FF',
  habitStretch: '#E7792E',
  habitStretchSoft: '#FFF1E4',
  habitSleep: '#8054D7',
  habitSleepSoft: '#F1EDFF',
  macroProtein: '#3A6CF7',
  macroCarbs: '#F5A443',
  macroFat: '#20B599',
  chartMissing: '#A8B5CA',
} as const;

export type ColorToken = keyof typeof colors;

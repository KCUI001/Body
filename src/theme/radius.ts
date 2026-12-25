// Concentric 5-step border radius scale:
// Outer Card/Sheet (20) -> padding (6-16) -> Inner Controls (14 / 10) -> Track/Badge (6)
export const radius = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 20,
  full: 9999,
} as const;

export type RadiusToken = keyof typeof radius;

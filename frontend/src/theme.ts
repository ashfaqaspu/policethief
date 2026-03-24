// ============================================================
// Police Thief — Design Tokens
// Modern, premium, and dynamic color palette
// ============================================================

export const COLORS = {
  // Brand
  primary: '#6366F1',     // Indigo
  primaryDark: '#4F46E5',
  secondary: '#EC4899',   // Pink
  accent: '#F59E0B',      // Amber

  // Roles
  king: '#FFD700',
  queen: '#FF69B4',
  prince: '#4169E1',
  princess: '#DDA0DD',
  minister: '#2E8B57',
  police: '#1E90FF',
  beggar: '#A0522D',
  thief: '#DC143C',

  // UI
  background: '#0F172A',  // Deep dark blue
  surface: '#1E293B',     // Card blue
  surfaceLight: '#334155',
  text: '#F8FAFC',
  textMuted: '#94A3B8',
  white: '#FFFFFF',
  black: '#000000',
  success: '#10B981',
  error: '#EF4444',
  warning: '#FBBF24',

  // Gradients
  primaryGradient: ['#6366F1', '#4F46E5'],
  accentGradient: ['#F59E0B', '#D97706'],
  dangerGradient: ['#EF4444', '#B91C1C'],
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const RADIUS = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

export const SHADOWS = {
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.41,
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  lg: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
    elevation: 8,
  },
} as const;

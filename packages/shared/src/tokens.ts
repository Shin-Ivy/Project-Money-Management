export interface SemanticPalette {
  surfaceBgCanvas: string;
  surfaceBgSheet: string;
  surfaceBgSubtle: string;
  surfaceBgHover: string;
  surfaceBorderGrid: string;
  surfaceBorderControl: string;
  surfaceTextPrimary: string;
  surfaceTextSecondary: string;
  surfaceTextMuted: string;
  accentPrimaryBg: string;
  accentPrimaryHover: string;
  accentPrimaryText: string;
  feedbackPositiveBg: string;
  feedbackPositiveBorder: string;
  feedbackPositiveText: string;
  feedbackWarningBg: string;
  feedbackWarningBorder: string;
  feedbackWarningText: string;
  feedbackNegativeBg: string;
  feedbackNegativeBorder: string;
  feedbackNegativeText: string;
  feedbackNeutralBg: string;
  feedbackNeutralBorder: string;
  feedbackNeutralText: string;
  overlayScrim: string;
}

export const designTokens = {
  light: {
    surfaceBgCanvas: '#F6F5F1',
    surfaceBgSheet: '#FFFFFF',
    surfaceBgSubtle: '#EFECE6',
    surfaceBgHover: '#F5F3EE',
    surfaceBorderGrid: '#D8D4CA',
    surfaceBorderControl: '#8A877D',
    surfaceTextPrimary: '#191916',
    surfaceTextSecondary: '#4B4A44',
    surfaceTextMuted: '#636159',
    accentPrimaryBg: '#14533C',
    accentPrimaryHover: '#0E3D2C',
    accentPrimaryText: '#FFFFFF',
    feedbackPositiveBg: 'rgba(15, 92, 63, 0.09)',
    feedbackPositiveBorder: 'rgba(15, 92, 63, 0.22)',
    feedbackPositiveText: '#0F5C3F',
    feedbackWarningBg: 'rgba(180, 83, 9, 0.09)',
    feedbackWarningBorder: 'rgba(180, 83, 9, 0.24)',
    feedbackWarningText: '#8A4500',
    feedbackNegativeBg: 'rgba(180, 35, 24, 0.09)',
    feedbackNegativeBorder: 'rgba(180, 35, 24, 0.22)',
    feedbackNegativeText: '#B42318',
    feedbackNeutralBg: 'rgba(75, 74, 68, 0.09)',
    feedbackNeutralBorder: 'rgba(75, 74, 68, 0.20)',
    feedbackNeutralText: '#4B4A44',
    overlayScrim: 'rgba(18, 19, 17, 0.56)',
  } satisfies SemanticPalette,
  dark: {
    surfaceBgCanvas: '#121311',
    surfaceBgSheet: '#1A1B18',
    surfaceBgSubtle: '#222420',
    surfaceBgHover: '#242621',
    surfaceBorderGrid: '#2E302A',
    surfaceBorderControl: '#737168',
    surfaceTextPrimary: '#F2F1EC',
    surfaceTextSecondary: '#C4C2B8',
    surfaceTextMuted: '#9C9A90',
    accentPrimaryBg: '#34A87B',
    accentPrimaryHover: '#4BC092',
    accentPrimaryText: '#0B1A13',
    feedbackPositiveBg: 'rgba(110, 224, 176, 0.12)',
    feedbackPositiveBorder: 'rgba(110, 224, 176, 0.26)',
    feedbackPositiveText: '#6EE0B0',
    feedbackWarningBg: 'rgba(246, 184, 104, 0.12)',
    feedbackWarningBorder: 'rgba(246, 184, 104, 0.28)',
    feedbackWarningText: '#F6B868',
    feedbackNegativeBg: 'rgba(248, 141, 134, 0.12)',
    feedbackNegativeBorder: 'rgba(248, 141, 134, 0.28)',
    feedbackNegativeText: '#F88D86',
    feedbackNeutralBg: 'rgba(184, 182, 172, 0.12)',
    feedbackNeutralBorder: 'rgba(184, 182, 172, 0.24)',
    feedbackNeutralText: '#B8B6AC',
    overlayScrim: 'rgba(0, 0, 0, 0.72)',
  } satisfies SemanticPalette,
  spacing: {
    1: 4,
    2: 8,
    3: 12,
    4: 16,
    5: 20,
    6: 24,
    8: 32,
    10: 40,
    12: 48,
  },
  radius: {
    xs: 4,
    sm: 6,
    md: 10,
    lg: 14,
    pill: 9999,
  },
  zIndex: {
    header: 300,
    sticky: 350,
    overlay: 400,
    modal: 500,
    toast: 800,
  },
} as const;

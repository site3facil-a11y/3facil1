import type React from 'react';
import type { StoreProfile } from '../types/store';

export const DEFAULT_STORE_THEME_COLOR = '#2563eb';

const HEX_COLOR_3_REGEX = /^#([0-9a-fA-F]{3})$/;
const HEX_COLOR_6_REGEX = /^#([0-9a-fA-F]{6})$/;

export function normalizeHexColor(value?: string | null): string | null {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (HEX_COLOR_6_REGEX.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  const match3 = trimmed.match(HEX_COLOR_3_REGEX);
  if (match3) {
    const [r, g, b] = match3[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return null;
  return {
    r: parseInt(normalized.slice(1, 3), 16),
    g: parseInt(normalized.slice(3, 5), 16),
    b: parseInt(normalized.slice(5, 7), 16),
  };
}

/**
 * Relative luminance according to WCAG 2.1 (0 = black, 1 = white).
 */
export function getRelativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;

  const toLinear = (channel: number) => {
    const sRgb = channel / 255;
    return sRgb <= 0.03928 ? sRgb / 12.92 : Math.pow((sRgb + 0.055) / 1.055, 2.4);
  };

  return 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
}

/**
 * Returns a high-contrast foreground color (#0f172a dark slate or #ffffff white)
 * for text/icons rendered on top of the given hex background.
 */
export function getContrastTextColor(hex: string): '#0f172a' | '#ffffff' {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return '#ffffff';

  const bgLuminance = getRelativeLuminance(normalized);
  const contrastWithWhite = (1.0 + 0.05) / (bgLuminance + 0.05);
  const contrastWithDark = (bgLuminance + 0.05) / (0.015 + 0.05); // #0f172a approx luminance

  return contrastWithDark >= contrastWithWhite ? '#0f172a' : '#ffffff';
}

export function isLightBrandColor(hex: string): boolean {
  return getContrastTextColor(hex) === '#0f172a';
}

/**
 * Darkens or lightens a hex color by a fraction (-1 to 1) while keeping valid #rrggbb format.
 */
export function shiftHexLuminance(hex: string, amount: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const adjust = (channel: number) =>
    amount >= 0
      ? clamp(channel + (255 - channel) * amount)
      : clamp(channel * (1 + amount));
  const toHex = (v: number) => v.toString(16).padStart(2, '0');
  return `#${toHex(adjust(rgb.r))}${toHex(adjust(rgb.g))}${toHex(adjust(rgb.b))}`;
}

export interface BrandThemeTokens {
  isActive: boolean;
  color: string;
  textColor: '#0f172a' | '#ffffff';
  isLight: boolean;
  borderColor: string;
  softBg: string;
  softBorder: string;
  accentTextOnLight: string;
  accentTextOnDark: string;
}

/**
 * Returns active brand color tokens ONLY when the store has explicitly customized its brand color.
 * Stores that never changed their color receive `null`, preserving their exact existing visuals.
 */
export function getStoreBrandTheme(
  store?: Pick<StoreProfile, 'themeColor' | 'themeColorCustomized'> | null
): BrandThemeTokens | null {
  if (!store?.themeColorCustomized) return null;
  return buildBrandThemeTokens(store.themeColor);
}

/**
 * Always builds brand theme tokens for a valid hex color (used in live preview while editing).
 */
export function buildBrandThemeTokens(color?: string | null): BrandThemeTokens | null {
  const normalized = normalizeHexColor(color);
  if (!normalized) return null;

  const rgb = hexToRgb(normalized)!;
  const luminance = getRelativeLuminance(normalized);
  const textColor = getContrastTextColor(normalized);
  const isLight = textColor === '#0f172a';

  // Ensure readable accent text/icons against light and dark card backgrounds
  const accentTextOnLight = luminance > 0.45 ? shiftHexLuminance(normalized, -0.58) : normalized;
  const accentTextOnDark = luminance < 0.2 ? shiftHexLuminance(normalized, 0.52) : normalized;

  // Ensure very light brand colors still have a visible border on white cards
  const borderColor = luminance > 0.8 ? '#cbd5e1' : normalized;

  return {
    isActive: true,
    color: normalized,
    textColor,
    isLight,
    borderColor,
    softBg: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${isLight ? 0.22 : 0.14})`,
    softBorder: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${luminance > 0.8 ? 0.55 : 0.35})`,
    accentTextOnLight,
    accentTextOnDark,
  };
}

export function getBrandButtonStyle(tokens: BrandThemeTokens | null): React.CSSProperties | undefined {
  if (!tokens) return undefined;
  return {
    backgroundColor: tokens.color,
    color: tokens.textColor,
    borderColor: tokens.borderColor,
  };
}

export function getBrandBadgeStyle(tokens: BrandThemeTokens | null): React.CSSProperties | undefined {
  if (!tokens) return undefined;
  return {
    backgroundColor: tokens.color,
    color: tokens.textColor,
    borderColor: tokens.borderColor,
  };
}

/**
 * Generates a subtle directional gradient rooted in the store's chosen brand color:
 * stronger on the left/top side and fading cleanly toward the opposite corner,
 * keeping card borders neutral and text easy to read.
 */
export function getBrandCardGradientStyle(
  tokens: BrandThemeTokens | null,
  isDark = false
): React.CSSProperties | undefined {
  if (!tokens) return undefined;
  const rgb = hexToRgb(tokens.color);
  if (!rgb) return undefined;
  if (isDark) {
    return {
      background: `linear-gradient(135deg, rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.34) 0%, rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.14) 55%, rgba(15, 23, 42, 0.92) 100%)`,
    };
  }
  return {
    background: `linear-gradient(135deg, rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.22) 0%, rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.08) 55%, rgba(255, 255, 255, 0.96) 100%)`,
  };
}

/**
 * Generates a directional gradient for icon badges matching the store's brand color:
 * strong on one side and lighter on the other, with high-contrast foreground icon color.
 */
export function getBrandIconGradientStyle(
  tokens: BrandThemeTokens | null
): React.CSSProperties | undefined {
  if (!tokens) return undefined;
  const lighter = shiftHexLuminance(tokens.color, tokens.isLight ? -0.18 : 0.32);
  return {
    background: `linear-gradient(135deg, ${tokens.color} 0%, ${lighter} 100%)`,
    color: tokens.textColor,
  };
}

export interface ContinuousBrandCardTheme {
  startColor: string;
  endColor: string;
  midpointColor: string;
  isDarkBackground: boolean;
  style: React.CSSProperties;
  titleColor: string;
  numberColor: string;
  subtitleColor: string;
  positiveColor: string;
  alertColor: string;
  iconNeedsShadow: boolean;
}

/**
 * Generates the slice theme for one card in a continuous horizontal brand gradient band
 * spanning `total` side-by-side cards: card 0 starts at the full saturated brand color
 * and each subsequent card picks up seamlessly where the previous card ended, fading to
 * a very light tint on the final card while keeping readable text contrast on every card.
 */
export function getContinuousBrandCardTheme(
  tokens: BrandThemeTokens | null,
  index: number,
  total = 5
): ContinuousBrandCardTheme {
  const baseColor = tokens?.color || DEFAULT_STORE_THEME_COLOR;
  const count = Math.max(1, total);
  const clampedIndex = Math.max(0, Math.min(count - 1, index));

  // Progress curve: rich & saturated at start, progressively lighter toward the final card
  const defaultStops = [0, 0.14, 0.34, 0.56, 0.76, 0.92];
  const stopAt = (boundary: number) => {
    if (count === 5 && boundary >= 0 && boundary <= 5) {
      return defaultStops[boundary];
    }
    const ratio = boundary / count;
    return Math.min(0.92, ratio * 0.92);
  };

  const startMix = stopAt(clampedIndex);
  const endMix = stopAt(clampedIndex + 1);
  const midMix = (startMix + endMix) / 2;

  const startColor = shiftHexLuminance(baseColor, startMix);
  const endColor = shiftHexLuminance(baseColor, endMix);
  const midpointColor = shiftHexLuminance(baseColor, midMix);

  const midpointText = getContrastTextColor(midpointColor);
  const isDarkBackground = midpointText === '#ffffff';

  const brandDarkAccent = getRelativeLuminance(baseColor) > 0.45
    ? shiftHexLuminance(baseColor, -0.58)
    : shiftHexLuminance(baseColor, -0.16);

  return {
    startColor,
    endColor,
    midpointColor,
    isDarkBackground,
    style: {
      background: `linear-gradient(90deg, ${startColor} 0%, ${endColor} 100%)`,
    },
    titleColor: isDarkBackground ? 'rgba(255, 255, 255, 0.94)' : '#1e293b',
    numberColor: isDarkBackground ? '#ffffff' : brandDarkAccent,
    subtitleColor: isDarkBackground ? 'rgba(255, 255, 255, 0.88)' : '#334155',
    positiveColor: isDarkBackground ? '#ffffff' : '#047857',
    alertColor: isDarkBackground ? '#ffffff' : '#be123c',
    iconNeedsShadow: !isDarkBackground,
  };
}


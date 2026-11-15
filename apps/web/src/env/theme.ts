// One mechanism for both habitats: html[data-scheme] selects the built-in palette, and every neutral token falls
// back to it when the matching --tg-theme-* variable is absent (styles/tokens.css).
import { THEME_COLOR, type TelegramWebApp } from './telegram';

export type Scheme = 'light' | 'dark';

let stopFollowingSystem: (() => void) | null = null;

export function applyScheme(scheme: Scheme): void {
  document.documentElement.dataset.scheme = scheme;
}

/** Browser: the scheme follows `prefers-color-scheme`. */
export function followSystemScheme(): void {
  if (stopFollowingSystem || typeof window.matchMedia !== 'function') return;
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const apply = (): void => applyScheme(media.matches ? 'dark' : 'light');
  apply();
  media.addEventListener('change', apply);
  stopFollowingSystem = () => media.removeEventListener('change', apply);
}

function leaveSystemScheme(): void {
  stopFollowingSystem?.();
  stopFollowingSystem = null;
}

/**
 * Mini App with the SDK: the scheme follows Telegram's `colorScheme` (the SDK itself keeps the --tg-theme-*
 * variables on <html> current), and the chrome around the webview takes the page colour.
 */
export function followTelegramTheme(webApp: TelegramWebApp): void {
  leaveSystemScheme();
  const apply = (): void => applyScheme(webApp.colorScheme === 'dark' ? 'dark' : 'light');
  apply();
  webApp.onEvent('themeChanged', apply);
  const paint = (minVersion: string, run: () => void): void => {
    try {
      if (webApp.isVersionAtLeast(minVersion)) run();
    } catch {
      // an old client: the chrome keeps Telegram's own colour
    }
  };
  paint('6.1', () => webApp.setHeaderColor('secondary_bg_color'));
  paint('6.1', () => webApp.setBackgroundColor('secondary_bg_color'));
  paint('7.10', () => webApp.setBottomBarColor('secondary_bg_color'));
}

function isDark(hex: string): boolean {
  const channel = (from: number): number => parseInt(hex.slice(from, from + 2), 16);
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5) < 128;
}

/**
 * Mini App without the SDK: set the --tg-theme-* variables by hand from the theme Telegram passed in the URL
 * fragment. Only `#rrggbb` values are applied. The scheme is derived from the background, because `colorScheme`
 * is not available.
 */
export function applyThemeParams(params: Readonly<Record<string, string>>): void {
  const root = document.documentElement;
  for (const [key, value] of Object.entries(params)) {
    if (THEME_COLOR.test(value)) root.style.setProperty(`--tg-theme-${key.replace(/_/g, '-')}`, value);
  }
  const background = params.bg_color ?? params.secondary_bg_color;
  if (background !== undefined && THEME_COLOR.test(background)) {
    leaveSystemScheme();
    applyScheme(isDark(background) ? 'dark' : 'light');
  }
}

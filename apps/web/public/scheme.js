// Avoid a flash of the wrong scheme before the app boots. Telegram's scheme is applied later by env/theme.ts.
document.documentElement.dataset.scheme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

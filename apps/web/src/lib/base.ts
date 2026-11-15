// The web app does not own its origin: it is served under a base path (`/web/`, see vite.config.ts) while the API
// lives next to it under `/api`. Everything inside the app speaks in app paths ('/', '/words', '/login'); these
// helpers are the only place that knows the prefix.

/** `import.meta.env.BASE_URL` without its trailing slash: '/web' in a build and in dev, '' in unit tests. */
export function baseOf(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '');
}

export const BASE = baseOf(import.meta.env.BASE_URL);

/** The address of an app path: '/' becomes '/web/', '/login' becomes '/web/login'. */
export function appUrl(path: string, base: string = BASE): string {
  return `${base}${path}`;
}

/** The app path of an address: '/web/login' becomes '/login', '/web/' and '/web' become '/'. Foreign paths stay as they are. */
export function appPath(pathname: string, base: string = BASE): string {
  if (base === '') return pathname;
  if (pathname === base) return '/';
  return pathname.startsWith(`${base}/`) ? pathname.slice(base.length) : pathname;
}

// Two tenants of this product share one build and one domain: German (the web app under `/web/`, the API under
// `/api`) and English (the same files under `/web/en/`, the API under `/api/en`). The tenant is read once, from the
// address the page was loaded at, and everything tenant-specific derives from it (base path, API prefix, storage keys,
// copy, the grammar modules).

export type Tenant = 'de' | 'en';

/** The tenant of an address: English under `/web/en` and everything below it, German for every other path. */
export function tenantOf(pathname: string): Tenant {
  return pathname === '/web/en' || pathname.startsWith('/web/en/') ? 'en' : 'de';
}

/** Decided at load and never changed: a page does not switch tenants while it runs. */
export const TENANT: Tenant = tenantOf(window.location.pathname);

/** The API prefix of a tenant: '/api' for German, '/api/en' for English. */
export function apiPrefixOf(tenant: Tenant): string {
  return tenant === 'en' ? '/api/en' : '/api';
}

export const API_PREFIX = apiPrefixOf(TENANT);

/** An API path with the prefix of the tenant: '/api/cards' becomes '/api/en/cards' for English. Other paths stay. */
export function tenantApiPath(path: string, tenant: Tenant = TENANT): string {
  if (!path.startsWith('/api/')) return path;
  return `${apiPrefixOf(tenant)}${path.slice('/api'.length)}`;
}

/** The grammar modules are German only: the English tenant has no module routes, no module block and no `/api/modules` calls. */
export function hasModules(tenant: Tenant = TENANT): boolean {
  return tenant === 'de';
}

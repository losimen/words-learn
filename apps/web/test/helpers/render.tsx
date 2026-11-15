// Renders a screen the way the signed-in app does: query client, router (in memory), auth context, toast host.
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';
import { setToken, setUnauthorizedHandler } from '../../src/api/client';
import { createQueryClient } from '../../src/api/queries';
import { AuthProvider } from '../../src/auth/AuthProvider';
import type { BootOutcome, Habitat } from '../../src/auth/bootstrap';
import { ToastHost, toast } from '../../src/components/Toast';
import { me } from './fixtures';

export const TEST_TOKEN = 'test-token-0123456789abcdef';

export interface RenderAppOptions {
  /** initial location, e.g. '/words?add=1' */
  path?: string;
  /** 'browser' (default) or 'telegram': what `useAuth().inTelegram` reports */
  habitat?: Habitat;
}

export interface RenderAppResult extends RenderResult {
  client: QueryClient;
  /** the current path with its query string, e.g. '/words?add=1' */
  path(): string;
}

/** A query client like the app's, except that a retry does not wait. */
export function createTestQueryClient(): QueryClient {
  const client = createQueryClient();
  const defaults = client.getDefaultOptions();
  client.setDefaultOptions({ ...defaults, queries: { ...defaults.queries, retryDelay: 0 } });
  return client;
}

export function renderApp(ui: ReactElement, options: RenderAppOptions = {}): RenderAppResult {
  toast.dismiss();
  setToken(null);
  setUnauthorizedHandler(null);
  const client = createTestQueryClient();
  const location = memoryLocation({ path: options.path ?? '/', record: true });
  const habitat = options.habitat ?? 'browser';
  const outcome: BootOutcome = {
    status: 'authed',
    habitat,
    token: TEST_TOKEN,
    me,
    initData: habitat === 'telegram' ? 'query_id=AAE&auth_date=1700000000&hash=00' : null,
    toast: null,
  };
  const view = render(
    <QueryClientProvider client={client}>
      <Router hook={location.hook} searchHook={location.searchHook}>
        <AuthProvider initialOutcome={outcome}>
          {ui}
          <ToastHost />
        </AuthProvider>
      </Router>
    </QueryClientProvider>,
  );
  return { ...view, client, path: () => location.history?.[location.history.length - 1] ?? '/' };
}

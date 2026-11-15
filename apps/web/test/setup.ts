import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// vitest runs without globals, so React Testing Library cannot register its automatic cleanup.
afterEach(() => cleanup());

// Registers jest-dom matchers (toBeInTheDocument, toHaveClass, ...) on
// Vitest's `expect` for every test file, DOM or not.
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';

// `globals: false` (see vite.config.ts) means Testing Library's own
// "afterEach" auto-detection never fires (it checks for a global afterEach),
// so unmount rendered trees explicitly between tests.
afterEach(() => {
  cleanup();
});

import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Tear the rendered tree down between tests so leftover DOM nodes don't
// leak into the next render. RTL does this automatically when `globals` is
// enabled in Vitest, but registering it explicitly keeps the contract
// clear and still works if someone ever flips `globals: false`.
afterEach(() => {
  cleanup();
});

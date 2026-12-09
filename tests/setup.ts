import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Testing Library turns React's act environment on only when global beforeAll/afterAll exist,
// and Vitest globals are off here. Without it React stays silent about state updates that land
// after a test has finished ("not wrapped in act(...)").
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

afterEach(() => {
  cleanup();
});

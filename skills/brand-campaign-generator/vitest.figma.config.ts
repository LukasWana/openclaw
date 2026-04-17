import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['figma/**/*.test.ts'],
    exclude: ['node_modules', 'dist', 'examples', 'assets']
  }
});
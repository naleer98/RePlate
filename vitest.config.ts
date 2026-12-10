import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@shared': path.resolve(__dirname, 'shared'),
    },
  },
  test: {
    globals: true,
    maxWorkers: 2,
    setupFiles: ['tests/setup.ts'],
    env: {
      NODE_ENV: 'test',
      GEMINI_API_KEY: '',
      FIREBASE_PROJECT_ID: '',
      RESEND_API_KEY: '',
    },
    include: ['tests/**/*.test.{ts,tsx}'],
    testTimeout: 15000,
  },
});

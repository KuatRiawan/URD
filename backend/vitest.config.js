import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/tests/**/*.test.js'],
    setupFiles: ['./src/tests/test-database.js'],
    fileParallelism: false,
    testTimeout: 30000
  }
});


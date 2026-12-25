import { defineConfig } from 'vitest/config';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@mecraft/core-bridge': fileURLToPath(new URL('./packages/core-bridge/src/index.ts', import.meta.url)),
      '@mecraft/studio-shell': fileURLToPath(new URL('./packages/studio-shell/src/index.ts', import.meta.url)),
      '@mecraft/ui-tokens': fileURLToPath(new URL('./packages/ui-tokens/src/index.ts', import.meta.url)),
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});

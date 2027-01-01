import { defineConfig } from 'vitest/config';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  // Pictures and scripts stay separate files, so the page can forbid inline scripts.
  build: { assetsInlineLimit: 0 },
  test: { include: ['src/**/*.test.ts', 'server/**/*.test.mjs'], environment: 'node' },
});

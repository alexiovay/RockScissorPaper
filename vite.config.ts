import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: {
    // Same origin in development as in production: the session cookie just works.
    proxy: { '/api': 'http://localhost:3001' },
  },
  test: {
    include: ['{src,server,shared}/**/*.test.ts'],
  },
});

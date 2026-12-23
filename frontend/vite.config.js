import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': { target: 'http://localhost:5000', changeOrigin: true } } },
  build: {
    target: 'es2020',
    rollupOptions: {
      output: { manualChunks: { three: ['three'], r3f: ['@react-three/fiber'], motion: ['framer-motion'] } },
    },
  },
  test: { environment: 'jsdom', globals: true, setupFiles: ['./src/test/setup.js'], css: false },
});

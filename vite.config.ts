import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src/site',
  base: './',
  plugins: [react()],
  json: { stringify: true },
  build: { outDir: '../../docs', emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 3000 },
  server: { port: 5291, strictPort: true, fs: { allow: ['../..'] } },
  preview: { port: 5292, strictPort: true },
});

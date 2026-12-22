import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const server = `http://127.0.0.1:${process.env.CUTROOM_PORT ?? 4317}`;

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: { '/api': { target: server, ws: true }, '/media': { target: server } },
  },
  // Only the workers use these. Found late, they would make the page reload the first time somebody cuts out a person.
  optimizeDeps: { include: ['@mediapipe/tasks-vision', '@huggingface/transformers'] },
  worker: { format: 'es' },
  build: { target: 'es2023', chunkSizeWarningLimit: 2500 },
});

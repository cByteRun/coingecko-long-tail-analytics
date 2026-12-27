import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const port = Number(process.env.API_PORT ?? 8787);

export default defineConfig({
  root: 'web',
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./web/src', import.meta.url)), '@shared': fileURLToPath(new URL('./shared', import.meta.url)) } },
  // The Host header passes through, so the API's same-origin check sees the address the page was opened at.
  server: { port: 5173, proxy: { '/api': { target: `http://127.0.0.1:${port}`, xfwd: true } } },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // The framework changes less often than the app, so it gets its own chunk and stays in the browser cache across releases.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'framework', test: /[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|@tanstack[\\/][^\\/]+)[\\/]/, priority: 10 }],
        },
      },
    },
  },
});

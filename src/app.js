import express from 'express';
import { fileURLToPath } from 'node:url';
import { api } from './routes.js';

const root = fileURLToPath(new URL('../public/', import.meta.url));
const icons = fileURLToPath(new URL('../node_modules/lucide-static/icons/', import.meta.url));
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', express.json({ limit: '4kb' }), api);
  app.use('/icons', express.static(icons));
  app.use(express.static(root));
  app.get('/report/:id', (_request, response) => response.sendFile('index.html', { root }));
  return app;
}

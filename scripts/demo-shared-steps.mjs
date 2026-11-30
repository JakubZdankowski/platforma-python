// Local-only prototype server. No Supabase client, credentials, proxy or production mutations.
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const snapshotPath = new URL('../course/shared-steps-demo/materials.local.json', import.meta.url);
let snapshot;
try { snapshot = await readFile(snapshotPath, 'utf8'); JSON.parse(snapshot); }
catch { console.error('Brak prywatnej kopii materiałów: course/shared-steps-demo/materials.local.json. Szczegóły w README prototypu.'); process.exit(1); }

const server = await createServer({
  configFile: false,
  envDir: false,
  envPrefix: 'PROTOTYPE_PUBLIC_',
  base: '/',
  mode: 'prototype',
  plugins: [react(), {
    name: 'local-shared-steps-prototype',
    configureServer(vite) {
      vite.middlewares.use((request, response, next) => {
        const port = request.socket.localPort ?? 4175;
        response.setHeader('Content-Security-Policy', `default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' ws://127.0.0.1:${port}; object-src 'none'; base-uri 'self'`);
        response.setHeader('Cache-Control', 'no-store');
        const path = request.url?.split('?')[0];
        if (path === '/__prototype/materials') {
          if (!['GET', 'HEAD'].includes(request.method ?? '')) { response.writeHead(405); response.end(); return; }
          response.setHeader('Content-Type', 'application/json; charset=utf-8');
          response.end(request.method === 'HEAD' ? '' : snapshot);
          return;
        }
        if (path === '/') request.url = '/src/student/prototype-shared-steps/index.html';
        else if (path === '/index.html' || /^\/(?:student|teacher|admin|auth|rest|functions)(?:\/|$)/.test(path ?? '')) {
          response.writeHead(404); response.end('To lokalne demo etapów, nie opublikowana aplikacja.'); return;
        }
        next();
      });
    },
  }],
  worker: { format: 'es' },
  server: { host: '127.0.0.1', port: 4175, strictPort: false, cors: false },
});
await server.listen();
console.log(`\nLokalne demo etapów: ${server.resolvedUrls?.local[0] ?? 'http://127.0.0.1:4175/'}\nMateriały: prywatna kopia. Zapis pracy: wyłącznie localStorage tej przeglądarki.\n`);
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { await server.close(); process.exit(0); });

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

let lastProxyWarnAt = 0;
function attachCleanProxyError(proxy) {
  proxy.on('error', (err, _req, res) => {
    const now = Date.now();
    if (now - lastProxyWarnAt > 5000) {
      lastProxyWarnAt = now;
      console.warn(
        `[vite] Backend not reachable on 127.0.0.1:4000 (${err.code || err.message}). Run "npm run dev" from repo root or "npm run dev:server".`
      );
    }
    if (res && !res.headersSent && typeof res.writeHead === 'function') {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Backend server unavailable on port 4000' }));
    } else if (res && typeof res.end === 'function') {
      res.end();
    }
  });
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:4000',
        changeOrigin: true,
        configure: attachCleanProxyError,
      },
      '/ws': {
        target: 'ws://127.0.0.1:4000',
        ws: true,
        configure: attachCleanProxyError,
      },
    },
  },
});

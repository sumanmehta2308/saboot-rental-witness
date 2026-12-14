import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const API_TARGET = process.env.VITE_DEV_PROXY_TARGET || 'http://127.0.0.1:5000';

function attachProxyErrorHandlers(proxy, label) {
  let lastLoggedAt = 0;

  proxy.on('error', (err, _req, res) => {
    const now = Date.now();
    if (now - lastLoggedAt > 5000) {
      lastLoggedAt = now;
      console.warn(`[vite-proxy:${label}] Backend unreachable (${err.code || err.message})`);
    }
    if (res && typeof res.writeHead === 'function' && !res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          success: false,
          code: 'BACKEND_UNAVAILABLE',
          message: 'Backend server is starting or unreachable on port 5000.',
        })
      );
    }
  });

  proxy.on('proxyReqWs', (_proxyReq, _req, socket) => {
    socket.on('error', (err) => {
      const now = Date.now();
      if (now - lastLoggedAt > 5000) {
        lastLoggedAt = now;
        console.warn(`[vite-ws:${label}] Socket closed transiently (${err.code || err.message})`);
      }
    });
  });
}

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: API_TARGET,
        changeOrigin: true,
        configure: (proxy) => attachProxyErrorHandlers(proxy, 'api'),
      },
      '/socket.io': {
        target: API_TARGET,
        changeOrigin: true,
        ws: true,
        configure: (proxy) => attachProxyErrorHandlers(proxy, 'ws'),
      },
    },
  },
});

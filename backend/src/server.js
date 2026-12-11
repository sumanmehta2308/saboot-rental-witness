import 'dotenv/config';
import http from 'http';
import { connectDB, disconnectDB } from './config/db.js';
import { closeRedisClient } from './config/redis.js';
import { createApp } from './app.js';
import { initSocketServer } from './sockets/socketManager.js';
import { ensureDemoSeeded } from './scripts/seed.js';

const PORT = Number(process.env.PORT || 5000);

async function start() {
  await connectDB();

  try {
    await ensureDemoSeeded();
  } catch (err) {
    console.warn('[Saboot API] Auto-seed skipped:', err.message);
  }

  const app = createApp();
  const httpServer = http.createServer(app);
  await initSocketServer(httpServer);

  httpServer.listen(PORT, () => {
    console.log(`[Saboot API] Listening on port ${PORT}`);
  });

  const shutdown = async () => {
    console.log('[Saboot API] Shutting down gracefully...');
    httpServer.close(async () => {
      await closeRedisClient();
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('[Saboot API] Fatal startup error:', err);
  process.exit(1);
});

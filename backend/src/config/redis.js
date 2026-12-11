import Redis from 'ioredis';

let sharedClient = null;

export function buildRedisOptions(extra = {}) {
  const url = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
  const isTls = url.startsWith('rediss://');

  return {
    maxRetriesPerRequest: null, 
    enableReadyCheck: false,
    ...(isTls ? { tls: { rejectUnauthorized: false } } : {}),
    ...extra,
  };
}

export function createRedisClient(extra = {}) {
  const url = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
  const client = new Redis(url, buildRedisOptions(extra));

  client.on('error', (err) => {
    console.error('[Redis] Client error:', err.message);
  });

  return client;
}

export function getRedisClient() {
  if (!sharedClient) {
    sharedClient = createRedisClient({ commandTimeout: 2000 });
  }
  return sharedClient;
}

export async function closeRedisClient() {
  if (sharedClient) {
    await sharedClient.quit();
    sharedClient = null;
  }
}

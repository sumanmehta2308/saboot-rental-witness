import Redis from 'ioredis';

let sharedClient = null;

export function buildRedisOptions(extra = {}) {
  const url = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
  const isTls = url.startsWith('rediss://');

  return {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    connectTimeout: 1500,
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
    sharedClient = createRedisClient({ commandTimeout: 800 });
  }
  return sharedClient;
}

/**
 * Execute a non-critical fail-open Redis operation without ever stalling an HTTP request.
 * If Redis is not ready or exceeds timeoutMs, immediately resolves to fallback.
 */
export async function runRedisFailOpen(fn, fallback = null, timeoutMs = 350) {
  try {
    const client = getRedisClient();
    if (!client || client.status !== 'ready') {
      return fallback;
    }

    let timerId;
    const timeoutPromise = new Promise((resolve) => {
      timerId = setTimeout(() => resolve(fallback), timeoutMs);
    });

    const result = await Promise.race([Promise.resolve().then(() => fn(client)), timeoutPromise]);
    clearTimeout(timerId);
    return result;
  } catch {
    return fallback;
  }
}

export async function closeRedisClient() {
  if (sharedClient) {
    await sharedClient.quit();
    sharedClient = null;
  }
}

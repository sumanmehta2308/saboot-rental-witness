import 'dotenv/config';
import { Worker } from 'bullmq';
import { connectDB, disconnectDB } from './config/db.js';
import { createRedisClient } from './config/redis.js';
import { SEAL_QUEUE_NAME } from './queues/seal.queue.js';
import { processSealInspectionJob } from './queues/seal.processor.js';

async function startWorker() {
  await connectDB();

  const worker = new Worker(SEAL_QUEUE_NAME, processSealInspectionJob, {
    connection: createRedisClient(),
    concurrency: 2,
    
    stalledInterval: 300000, 
    drainDelay: 30, 
  });

  worker.on('completed', (job) => {
    console.log(`[Worker] Completed job ${job.id}`);
  });

  worker.on('failed', (job, err) => {
    console.error(`[Worker] Failed job ${job?.id}:`, err.message);
  });

  worker.on('error', (err) => {
    console.error('[Worker] Redis/Worker error:', err.message);
  });

  console.log('[Saboot Worker] Listening for sealing jobs (low-polling Upstash mode)...');

  const shutdown = async () => {
    await worker.close();
    await disconnectDB();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startWorker().catch((err) => {
  console.error('[Saboot Worker] Fatal error:', err);
  process.exit(1);
});

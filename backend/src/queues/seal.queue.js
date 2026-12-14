import { Queue } from 'bullmq';
import { createRedisClient } from '../config/redis.js';

export const SEAL_QUEUE_NAME = 'saboot-seal-queue';

let sealQueue = null;

export function getSealQueue() {
  if (!sealQueue) {
    sealQueue = new Queue(SEAL_QUEUE_NAME, {
      connection: createRedisClient(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: true,
        removeOnFail: 100,
      },
    });
    sealQueue.on('error', (err) => {
      console.error('[SealQueue] Error:', err.message);
    });
  }
  return sealQueue;
}

export async function enqueueSealJob(inspectionId) {
  const queue = getSealQueue();
  return queue.add('seal-inspection', { inspectionId }, { jobId: `seal-${inspectionId}` });
}

import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import jwt from 'jsonwebtoken';
import { createRedisClient } from '../config/redis.js';
import { Tenancy } from '../models/Tenancy.model.js';

export const REALTIME_CHANNEL = 'saboot:realtime_events';

let io = null;
let bridgePublisher = null;

export async function initSocketServer(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || 'http://localhost:5173',
      credentials: true,
    },
  });

  if (process.env.REDIS_URL) {
    try {
      const pubClient = createRedisClient();
      const subClient = pubClient.duplicate();
      io.adapter(createAdapter(pubClient, subClient));

      
      const bridgeSubscriber = createRedisClient();
      await bridgeSubscriber.subscribe(REALTIME_CHANNEL);
      bridgeSubscriber.on('message', (channel, message) => {
        if (channel !== REALTIME_CHANNEL) return;
        try {
          const { tenancyId, event, payload } = JSON.parse(message);
          emitTenancyEvent(tenancyId, event, payload);
        } catch (err) {
          console.warn('[Socket.io] Failed to parse bridge message:', err.message);
        }
      });

      console.log('[Socket.io] Redis adapter & worker Pub/Sub bridge enabled');
    } catch (err) {
      console.warn('[Socket.io] Falling back to in-memory adapter:', err.message);
    }
  }

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Unauthorized socket connection'));
    try {
      const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
      socket.user = { id: decoded.sub, systemRole: decoded.systemRole };
      return next();
    } catch {
      return next(new Error('Invalid socket token'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('join:tenancy', async (tenancyId) => {
      try {
        const tenancy = await Tenancy.findById(tenancyId).select('ownerId tenants.userId').lean();
        if (!tenancy) return;

        const uid = String(socket.user.id);
        const isAllowed =
          String(tenancy.ownerId) === uid ||
          tenancy.tenants.some((t) => String(t.userId) === uid) ||
          ['ADMIN', 'MEDIATOR'].includes(socket.user.systemRole);

        if (isAllowed) {
          socket.join(`tenancy:${tenancyId}`);
        }
      } catch {
        
      }
    });

    socket.on('leave:tenancy', (tenancyId) => {
      socket.leave(`tenancy:${tenancyId}`);
    });
  });

  return io;
}

export function emitTenancyEvent(tenancyId, event, payload) {
  if (!io) return;
  io.to(`tenancy:${String(tenancyId)}`).emit(event, payload);
}

export async function publishRealtimeEvent(tenancyId, event, payload) {
  if (!process.env.REDIS_URL) return;
  try {
    if (!bridgePublisher) {
      bridgePublisher = createRedisClient({ commandTimeout: 2000 });
    }
    await bridgePublisher.publish(
      REALTIME_CHANNEL,
      JSON.stringify({ tenancyId: String(tenancyId), event, payload })
    );
  } catch (err) {
    console.warn('[Worker] Failed to publish realtime event:', err.message);
  }
}

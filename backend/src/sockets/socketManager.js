import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import jwt from 'jsonwebtoken';
import { createRedisClient } from '../config/redis.js';
import { Tenancy } from '../models/Tenancy.model.js';

export const REALTIME_CHANNEL = 'saboot:realtime_events';

let io = null;
let bridgePublisher = null;

export async function initSocketServer(httpServer) {
  const allowedOrigins = [
    process.env.CLIENT_URL,
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ].filter(Boolean);

  io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
    pingTimeout: 20000,
    pingInterval: 25000,
  });

  if (process.env.REDIS_URL) {
    Promise.resolve()
      .then(async () => {
        const pubClient = createRedisClient();
        const subClient = pubClient.duplicate();
        subClient.on('error', (err) => {
          console.error('[Redis:SocketSub] Client error:', err.message);
        });
        io.adapter(createAdapter(pubClient, subClient));

        const bridgeSubscriber = createRedisClient();
        await bridgeSubscriber.subscribe(REALTIME_CHANNEL);
        bridgeSubscriber.on('message', (channel, message) => {
          if (channel !== REALTIME_CHANNEL) return;
          try {
            const parsed = JSON.parse(message);
            if (parsed.scope === 'user' && parsed.userId) {
              emitUserEvent(parsed.userId, parsed.event, parsed.payload);
            } else if (parsed.tenancyId) {
              emitTenancyEvent(parsed.tenancyId, parsed.event, parsed.payload);
            }
          } catch (err) {
            console.warn('[Socket.io] Failed to parse bridge message:', err.message);
          }
        });

        console.log('[Socket.io] Redis adapter & worker Pub/Sub bridge enabled');
      })
      .catch((err) => {
        console.warn('[Socket.io] Falling back to in-memory adapter:', err.message);
      });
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
    if (socket.user?.id) {
      socket.join(`user:${String(socket.user.id)}`);
    }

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

export function emitUserEvent(userId, event, payload) {
  if (!io || !userId) return;
  io.to(`user:${String(userId)}`).emit(event, payload);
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

export async function publishUserEvent(userId, event, payload) {
  if (!process.env.REDIS_URL || !userId) return;
  try {
    if (!bridgePublisher) {
      bridgePublisher = createRedisClient({ commandTimeout: 2000 });
    }
    await bridgePublisher.publish(
      REALTIME_CHANNEL,
      JSON.stringify({ scope: 'user', userId: String(userId), event, payload })
    );
  } catch (err) {
    console.warn('[Worker] Failed to publish user event:', err.message);
  }
}

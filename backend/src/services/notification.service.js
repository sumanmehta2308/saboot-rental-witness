import { Notification } from '../models/Notification.model.js';
import { emitUserEvent, publishUserEvent } from '../sockets/socketManager.js';

export async function createNotification({ userId, tenancyId = null, type, title, message, link = '/' }) {
  if (!userId) return null;
  try {
    const doc = await Notification.create({
      userId,
      tenancyId,
      type,
      title,
      message,
      link,
    });
    const payload = doc.toObject();
    emitUserEvent(userId, 'notification:new', payload);
    return doc;
  } catch (err) {
    console.warn('[Notification] Failed to create notification:', err.message);
    return null;
  }
}

export async function notifyUsers(userIds = [], { tenancyId = null, type, title, message, link = '/', viaWorkerPubSub = false }) {
  const uniqueIds = [...new Set(userIds.filter(Boolean).map((id) => String(id)))];
  if (uniqueIds.length === 0) return [];

  try {
    const docs = await Notification.insertMany(
      uniqueIds.map((userId) => ({
        userId,
        tenancyId,
        type,
        title,
        message,
        link,
      }))
    );

    for (const doc of docs) {
      const payload = doc.toObject();
      if (viaWorkerPubSub) {
        await publishUserEvent(doc.userId, 'notification:new', payload);
      } else {
        emitUserEvent(doc.userId, 'notification:new', payload);
      }
    }
    return docs;
  } catch (err) {
    console.warn('[Notification] Bulk create failed:', err.message);
    return [];
  }
}

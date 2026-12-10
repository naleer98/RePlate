import { Router } from 'express';
import { dbStore } from '../db/store.js';
import { requireAuth, type AuthenticatedRequest } from '../auth.js';

export const notificationRouter = Router();

notificationRouter.use(requireAuth);

notificationRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const notifications = await dbStore.read((db) =>
    db.notifications.filter((n) => n.userId === req.user!.id)
  );
  res.json({
    notifications,
    unreadCount: notifications.filter((n) => !n.read).length,
  });
});

notificationRouter.post('/:id/read', async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  await dbStore.withLock((db) => {
    const n = db.notifications.find((item) => item.id === id && item.userId === req.user!.id);
    if (n) n.read = true;
  });
  res.json({ ok: true });
});

notificationRouter.post('/read-all', async (req: AuthenticatedRequest, res) => {
  await dbStore.withLock((db) => {
    for (const n of db.notifications) {
      if (n.userId === req.user!.id) n.read = true;
    }
  });
  res.json({ ok: true });
});

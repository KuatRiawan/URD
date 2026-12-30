import { Router } from 'express';
import Joi from 'joi';
import { query } from '../../database/pool.js';
import { authenticate } from '../../middleware/authenticate.js';
import { validate } from '../../middleware/validate.js';
import { AppError, parsePagination } from '../../utils/http.js';
import {
  countUserPushSubscriptions,
  getPublicVapidKey,
  isWebPushConfigured,
  removePushSubscription,
  savePushSubscription,
  sendWebPushToUser
} from '../../services/web-push.js';
import { registerSseClient } from '../../services/realtime-sse.js';

const router = Router();
router.use(authenticate);

const subscribePushSchema = Joi.object({
  endpoint: Joi.string().uri({ scheme: ['https'] }).max(2000).required(),
  keys: Joi.object({
    p256dh: Joi.string().min(10).max(500).required(),
    auth: Joi.string().min(6).max(500).required()
  }).required()
});

const unsubscribePushSchema = Joi.object({
  endpoint: Joi.string().uri({ scheme: ['https'] }).max(2000).required()
});

router.get('/push/config', async (req, res, next) => {
  try {
    const enabled = isWebPushConfigured();
    const subscribedDevices = enabled ? await countUserPushSubscriptions(req.user.id) : 0;
    return res.json({
      enabled,
      publicKey: enabled ? getPublicVapidKey() : null,
      subscribedDevices
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/push/subscribe', validate(subscribePushSchema), async (req, res, next) => {
  try {
    if (!isWebPushConfigured()) {
      throw new AppError(503, 'PUSH_NOT_CONFIGURED', 'Layanan push notifikasi belum dikonfigurasi di server.');
    }
    const { endpoint, keys } = req.body;
    const subscription = await savePushSubscription({
      userId: req.user.id,
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      userAgent: String(req.headers['user-agent'] || '').slice(0, 300) || null
    });
    return res.status(201).json({
      message: 'Notifikasi perangkat berhasil diaktifkan.',
      subscription
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/push/unsubscribe', validate(unsubscribePushSchema), async (req, res, next) => {
  try {
    await removePushSubscription({
      userId: req.user.id,
      endpoint: req.body.endpoint
    });
    return res.json({ message: 'Notifikasi perangkat dinonaktifkan.' });
  } catch (err) {
    return next(err);
  }
});

router.post('/push/test', async (req, res, next) => {
  try {
    if (!isWebPushConfigured()) {
      throw new AppError(503, 'PUSH_NOT_CONFIGURED', 'Layanan push notifikasi belum dikonfigurasi di server.');
    }
    const result = await sendWebPushToUser(req.user.id, {
      title: 'Notifikasi URD Aktif',
      body: 'Notifikasi tugas lapangan, review LHPP, dan pengesahan akan langsung masuk ke perangkat ini.',
      url: '/app/notifications',
      tag: 'urd-push-test'
    });
    return res.json({
      message:
        result.sent > 0
          ? `Notifikasi uji berhasil dikirim ke ${result.sent} perangkat.`
          : 'Belum ada perangkat aktif yang berlangganan notifikasi pada akun ini.',
      ...result
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/stream', (req, res) => {
  req.setTimeout?.(0);
  res.setTimeout?.(0);
  const cleanup = registerSseClient(req.user.id, res);
  req.on('close', cleanup);
});

router.get('/', async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query, 25, 100);
    const [countRes, unreadRes, listRes] = await Promise.all([
      query('SELECT count(*)::int AS total FROM notifications WHERE user_id = $1', [req.user.id]),
      query(
        'SELECT count(*)::int AS unread FROM notifications WHERE user_id = $1 AND read_at IS NULL',
        [req.user.id]
      ),
      query(
        `SELECT * FROM notifications
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT $2 OFFSET $3`,
        [req.user.id, limit, offset]
      )
    ]);

    return res.json({
      items: listRes.rows,
      unreadCount: unreadRes.rows[0].unread,
      page,
      limit,
      total: countRes.rows[0].total
    });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/read', async (req, res, next) => {
  try {
    const { rows } = await query(
      `UPDATE notifications
       SET read_at = COALESCE(read_at, now())
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [req.params.id, req.user.id]
    );
    if (!rows[0]) {
      throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notifikasi tidak ditemukan.');
    }
    return res.json({ notification: rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.post('/read-all', async (req, res, next) => {
  try {
    await query(
      'UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL',
      [req.user.id]
    );
    return res.json({ message: 'Seluruh notifikasi ditandai telah dibaca.' });
  } catch (err) {
    return next(err);
  }
});

export default router;


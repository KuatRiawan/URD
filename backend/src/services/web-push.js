import * as webpush from 'web-push';
import { query } from '../database/pool.js';
import { logger } from './logger.js';

let configuredSignature = null;

function getVapidConfig() {
  const publicKey = String(process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = String(process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = String(process.env.VAPID_SUBJECT || 'mailto:developer.urd@gmail.com').trim();
  return { publicKey, privateKey, subject };
}

export function isWebPushConfigured() {
  const { publicKey, privateKey } = getVapidConfig();
  return Boolean(publicKey && privateKey);
}

export function getPublicVapidKey() {
  return getVapidConfig().publicKey || null;
}

function ensureVapidConfigured() {
  const { publicKey, privateKey, subject } = getVapidConfig();
  if (!publicKey || !privateKey) return false;
  const sig = `${subject}|${publicKey}`;
  if (configuredSignature !== sig) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    configuredSignature = sig;
  }
  return true;
}

export async function savePushSubscription({ userId, endpoint, p256dh, auth, userAgent = null }) {
  const { rows } = await query(
    `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, updated_at)
     VALUES ($1, $2, $3, $4, $5, now())
     ON CONFLICT (user_id, endpoint)
     DO UPDATE SET
       p256dh = EXCLUDED.p256dh,
       auth = EXCLUDED.auth,
       user_agent = EXCLUDED.user_agent,
       updated_at = now()
     RETURNING id, endpoint, created_at, updated_at`,
    [userId, endpoint, p256dh, auth, userAgent]
  );
  return rows[0];
}

export async function removePushSubscription({ userId, endpoint }) {
  await query(
    `DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2`,
    [userId, endpoint]
  );
}

export async function countUserPushSubscriptions(userId) {
  const { rows } = await query(
    `SELECT count(*)::int AS cnt FROM push_subscriptions WHERE user_id = $1`,
    [userId]
  );
  return rows[0]?.cnt || 0;
}

export async function sendWebPushToUser(userId, payload) {
  if (!userId || !ensureVapidConfigured()) {
    return { sent: 0, skipped: true };
  }

  let subscriptions;
  try {
    const { rows } = await query(
      `SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1`,
      [userId]
    );
    subscriptions = rows;
  } catch (err) {
    logger.warn('webpush.query_failed', { error: err?.message });
    return { sent: 0, failed: 0 };
  }

  if (!subscriptions.length) return { sent: 0, failed: 0 };

  const body = JSON.stringify({
    title: payload?.title || 'PT Upaya Riksa Daya',
    body: payload?.body || 'Ada pembaruan operasional baru di URD.',
    url: payload?.url || '/app/notifications',
    tag: payload?.tag || 'urd-notification',
    timestamp: Date.now()
  });

  let sent = 0;
  let failed = 0;

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth }
          },
          body,
          { TTL: 86400 }
        );
        sent += 1;
      } catch (err) {
        failed += 1;
        const statusCode = err?.statusCode;
        // 404 / 410 berarti langganan browser sudah kadaluarsa atau dicabut -> bersihkan otomatis
        if (statusCode === 404 || statusCode === 410) {
          await query('DELETE FROM push_subscriptions WHERE id = $1', [sub.id]).catch(() => {});
        } else {
          logger.warn('webpush.send_failed', {
            statusCode: statusCode || null,
            error: err?.message
          });
        }
      }
    })
  );

  return { sent, failed };
}

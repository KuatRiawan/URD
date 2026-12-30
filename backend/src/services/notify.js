import { afterCommit, query } from '../database/pool.js';
import { env } from '../config/env.js';
import { sendWebPushToUser } from './web-push.js';
import { sendWhatsApp } from './notifier.js';
import { publishUserEvent } from './realtime-sse.js';
import { getWhatsAppNotificationSettings } from './system-settings-service.js';

const NOTIFICATION_TYPE_TO_EVENT_KEY = {
  ASSIGNMENT_NEW: 'assignment',
  ASSIGNMENT_REASSIGNED: 'assignment',
  SCHEDULE_CHANGED: 'assignment',
  SCHEDULE_UPDATED: 'assignment',
  ACTIVITY_CANCELLED: 'assignment',
  ORDER_CANCELLED: 'assignment',
  ORDER_NEW: 'order',
  LHPP_SUBMITTED_TO_ADMIN: 'lhpp_review',
  LHPP_READY_TO_FINALIZE: 'lhpp_review',
  LHPP_AK3_TASK_ASSIGNED: 'lhpp_review',
  LHPP_FORWARDED_TO_AK3: 'lhpp_review',
  LHPP_RETURNED: 'lhpp_revision',
  INSPECTION_REVISION_REQUESTED: 'lhpp_revision',
  LHPP_AK3_APPROVED: 'lhpp_approved',
  BAP_FINALIZED: 'lhpp_approved',
  BAP_PREPARED: 'lhpp_approved',
  OPERATIONAL_ISSUE: 'issues',
  OPERATIONAL_ISSUE_UPDATE: 'issues'
};

export async function sendOperationalWhatsAppNotification({
  notificationId,
  userId,
  type,
  title,
  body,
  link
}) {
  const eventKey = NOTIFICATION_TYPE_TO_EVENT_KEY[String(type || '').toUpperCase()];
  if (!eventKey) return { skipped: true, reason: 'UNMAPPED_TYPE' };

  const settings = await getWhatsAppNotificationSettings();
  if (!settings.enabled || settings.events?.[eventKey] === false) {
    return { skipped: true, reason: 'DISABLED' };
  }

  const { rows } = await query(
    `SELECT full_name, phone FROM users WHERE id = $1 AND is_active = true`,
    [userId]
  );
  const recipient = rows[0];
  const rawPhone = String(recipient?.phone || '').replace(/[^0-9]/g, '');
  if (rawPhone.length < 8) {
    return { skipped: true, reason: 'NO_PHONE' };
  }

  const baseUrl = String(env.appBaseUrl || 'https://myurd.tech').replace(/\/+$/, '');
  const fullLink = link ? `${baseUrl}${link.startsWith('/') ? link : `/${link}`}` : `${baseUrl}/app/notifications`;
  const lines = [
    '*[PT Upaya Riksa Daya]*',
    `*${title}*`,
    body ? `\n${body}` : '',
    `\nBuka aplikasi: ${fullLink}`
  ].filter(Boolean);

  return await sendWhatsApp({
    to: recipient.phone,
    message: lines.join('\n'),
    idempotencyKey: notificationId ? `OP:${notificationId}` : undefined
  });
}

export async function createNotification(
  { userId, type, title, body = null, link = null },
  dbClient = null
) {
  const runner = dbClient || { query };
  const { rows } = await runner.query(
    `INSERT INTO notifications (user_id, type, title, body, link)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [userId, type, title, body, link]
  );

  const created = rows[0];
  if (created) {
    afterCommit(dbClient, () => {
      publishUserEvent(userId, 'notification', {
        id: created.id,
        type: created.type,
        title: created.title,
        body: created.body,
        link: created.link,
        created_at: created.created_at
      });
    });
  }

  // Kirim Web Push & WhatsApp operasional secara asinkron tanpa menghambat transaksi bisnis
  if (process.env.NODE_ENV !== 'test') {
    const createdId = created?.id;
    afterCommit(dbClient, () => {
      sendWebPushToUser(userId, {
        title,
        body: body || title,
        url: link || '/app/notifications',
        tag: type || 'urd-notification'
      }).catch(() => {});

      sendOperationalWhatsAppNotification({
        notificationId: createdId,
        userId,
        type,
        title,
        body,
        link
      }).catch(() => {});
    });
  }

  return created;
}

const NOTIFY_ROLE_ALIASES = {
  PIMPINAN: ['PIMPINAN', 'MANAGER'],
  MANAGER: ['PIMPINAN', 'MANAGER'],
  INSPECTOR: ['INSPECTOR', 'AHLI_K3'],
  AHLI_K3: ['INSPECTOR', 'AHLI_K3']
};

export async function notifyRoles(
  { roles, type, title, body = null, link = null },
  dbClient = null
) {
  const runner = dbClient || { query };
  const expanded = new Set();
  for (const r of roles || []) {
    expanded.add(r);
    for (const alias of NOTIFY_ROLE_ALIASES[r] || []) expanded.add(alias);
  }
  const { rows: users } = await runner.query(
    `SELECT id FROM users WHERE role = ANY($1::text[]) AND is_active = true`,
    [[...expanded]]
  );
  for (const u of users) {
    await createNotification({ userId: u.id, type, title, body, link }, dbClient);
  }
}


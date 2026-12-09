import cron from 'node-cron';
import { dispatchDueReminders } from '../modules/reminders/routes.js';
import { dispatchClientReminders } from '../services/client-reminders.js';
import { logger, sendOperationalAlert } from '../services/logger.js';

export function startReminderJob() {
  // Berjalan setiap hari pukul 07:00 waktu server
  return cron.schedule('0 7 * * *', async () => {
    try {
      await dispatchDueReminders();
    } catch (err) {
      logger.error('scheduler.due_reminders_failed', { error: err });
      void sendOperationalAlert({
        severity: 'MEDIUM',
        key: 'scheduler:due_reminders',
        title: 'Gagal menjalankan evaluasi pengingat harian URD',
        details: { error: err?.message }
      });
    }
    try {
      const summary = await dispatchClientReminders();
      logger.info('scheduler.client_reminders_completed', { summary });
    } catch (err) {
      logger.error('scheduler.client_reminders_failed', { error: err });
      void sendOperationalAlert({
        severity: 'MEDIUM',
        key: 'scheduler:client_reminders',
        title: 'Gagal mengirim pengingat perpanjangan klien harian',
        details: { error: err?.message }
      });
    }
  });
}

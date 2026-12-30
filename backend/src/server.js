import { app } from './app.js';
import { env, validateProductionEnv } from './config/env.js';
import { pool } from './database/pool.js';
import { startReminderJob } from './jobs/reminder-scheduler.js';
import { logger, sendOperationalAlert } from './services/logger.js';
import { closeAllSseConnections } from './services/realtime-sse.js';

validateProductionEnv(env, { strict: true });

let reminderTask = null;
let isShuttingDown = false;

const server = app.listen(env.port, () => {
  logger.info('server.started', {
    port: env.port,
    nodeEnv: env.nodeEnv,
    trustProxy: env.trustProxy,
    enableHsts: env.enableHsts
  });
  if (!env.isTest) {
    reminderTask = startReminderJob();
  }
});

async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  logger.info('server.shutdown_started', { signal });

  const forceTimer = setTimeout(() => {
    logger.error('server.shutdown_forced_timeout', { signal });
    process.exit(1);
  }, 10000);
  forceTimer.unref();

  try {
    reminderTask?.stop?.();
  } catch (err) {
    logger.warn('server.reminder_stop_failed', { error: err?.message });
  }

  closeAllSseConnections();

  server.close(async () => {
    try {
      await pool.end();
      logger.info('server.shutdown_completed', { signal });
      process.exit(0);
    } catch (err) {
      logger.error('server.pool_close_failed', { error: err });
      process.exit(1);
    }
  });
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.error('process.unhandled_rejection', { error: reason });
  void sendOperationalAlert({
    severity: 'CRITICAL',
    key: 'process:unhandled_rejection',
    title: 'Unhandled Promise Rejection pada Backend URD',
    details: { message: String(reason?.message || reason).slice(0, 300) }
  });
});

process.on('uncaughtException', (err) => {
  logger.error('process.uncaught_exception', { error: err });
  void sendOperationalAlert({
    severity: 'CRITICAL',
    key: 'process:uncaught_exception',
    title: 'Uncaught Exception pada Backend URD — Proses Dihentikan',
    details: { message: String(err?.message || err).slice(0, 300) }
  });
  setTimeout(() => process.exit(1), 500).unref();
});

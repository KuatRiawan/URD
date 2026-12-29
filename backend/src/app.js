import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { checkDatabaseHealth, getPoolStats } from './database/pool.js';
import { authenticate } from './middleware/authenticate.js';
import { authorize } from './middleware/authorize.js';
import { errorHandler } from './middleware/error-handler.js';
import { notFound } from './middleware/not-found.js';
import auditRoutes from './modules/audit-log/routes.js';
import authRoutes from './modules/auth/routes.js';
import bapRoutes from './modules/bap/routes.js';
import clientRoutes from './modules/clients/routes.js';
import dashboardAndFileRoutes from './modules/dashboard-files.js';
import distributionRoutes from './modules/distributions/routes.js';
import portalRoutes from './modules/portal/routes.js';
import searchRoutes from './modules/search/routes.js';
import verifyRoutes from './modules/verify/routes.js';
import equipmentTypeRoutes from './modules/equipment-types/routes.js';
import inspectionRoutes from './modules/inspections/routes.js';
import inspectorRoutes from './modules/inspectors/routes.js';
import lhppRoutes from './modules/lhpp/routes.js';
import lhppTemplateRoutes from './modules/lhpp-templates/routes.js';
import notificationRoutes from './modules/notifications/routes.js';
import operationalIssueRoutes from './modules/operational-issues/routes.js';
import objectRoutes from './modules/objects/routes.js';
import orderRoutes from './modules/orders/routes.js';
import reminderRoutes from './modules/reminders/routes.js';
import scheduleRoutes from './modules/scheduling/routes.js';
import suketRoutes from './modules/suket/routes.js';
import systemSettingsRoutes from './modules/system-settings/routes.js';
import userRoutes from './modules/users/routes.js';
import { logger } from './services/logger.js';
import { getMetricsSnapshot, recordHttpMetric } from './services/metrics.js';
import { AppError } from './utils/http.js';

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', env.trustProxy);

// Request correlation ID & request latency/metrics tracking
app.use((req, res, next) => {
  const incoming = typeof req.headers['x-request-id'] === 'string' ? req.headers['x-request-id'].trim() : '';
  const requestId = incoming && incoming.length <= 64 ? incoming : crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
    // Never persist bearer secrets embedded in a URL (client portal token).
    const safePath = String(req.originalUrl || req.url || '').replace(
      /(\/api\/v1\/portal\/access\/)[^/?#]+/i,
      '$1:token'
    );
    recordHttpMetric({
      statusCode: res.statusCode,
      durationMs,
      path: safePath
    });
    if (!env.isTest) {
      const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
      logger[level]('http.request', {
        requestId,
        method: req.method,
        path: safePath,
        statusCode: res.statusCode,
        durationMs: Math.round(durationMs * 100) / 100,
        ip: req.ip
      });
    }
  });
  next();
});

app.use(
  helmet({
    hsts: env.isProd && env.enableHsts ? { maxAge: 31536000, includeSubDomains: true } : false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    frameguard: { action: 'sameorigin' },
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        ...(env.allowInsecureOriginInProd ? { 'upgrade-insecure-requests': null } : {}),
        'connect-src': ["'self'", 'blob:', 'data:'],
        'frame-src': ["'self'", 'blob:'],
        'object-src': ["'self'", 'blob:'],
        'worker-src': ["'self'", 'blob:'],
        'img-src': ["'self'", 'data:', 'blob:']
      }
    },
    crossOriginResourcePolicy: { policy: 'same-site' }
  })
);

const allowedOrigins = env.corsOrigin
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
app.use(
  cors({
    origin(origin, cb) {
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        (env.nodeEnv === 'development' &&
          (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ||
            /\.ngrok(-free)?\.(app|dev|io)$/.test(origin) ||
            origin.includes('.ngrok')))
      ) {
        return cb(null, true);
      }
      return cb(new AppError(403, 'CORS_FORBIDDEN', 'Origin tidak diizinkan.'));
    },
    exposedHeaders: ['Content-Disposition'],
    credentials: true
  })
);

app.use(cookieParser());
app.use(express.json({ limit: '5mb' }));

// Perlindungan CSRF untuk request mutasi yang mengandalkan cookie HttpOnly:
// mewajibkan custom header X-Requested-With atau Authorization Bearer, serta memeriksa Origin bila ada.
app.use((req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const usesCookies = Boolean(req.cookies?.urd_access || req.cookies?.urd_refresh);
  const hasBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));
  const hasXhrHeader = req.headers['x-requested-with'] === 'XMLHttpRequest';

  if (usesCookies && !hasBearer && !hasXhrHeader) {
    return next(
      new AppError(
        403,
        'CSRF_PROTECTED',
        'Permintaan ditolak karena header keamanan X-Requested-With tidak disertakan.'
      )
    );
  }
  return next();
});

if (!env.isTest) {
  app.use(
    '/api/v1/auth/login',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 25,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        error: {
          code: 'RATE_LIMITED',
          message: 'Terlalu banyak percobaan masuk. Silakan coba kembali beberapa saat lagi.'
        }
      }
    })
  );
  app.use(
    '/api/v1/auth/refresh',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 200,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        error: {
          code: 'RATE_LIMITED',
          message: 'Terlalu banyak permintaan pembaruan sesi. Coba beberapa saat lagi.'
        }
      }
    })
  );
  app.use(
    '/api/v1/auth/password',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 20,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        error: {
          code: 'RATE_LIMITED',
          message: 'Terlalu banyak percobaan ubah kata sandi. Coba beberapa saat lagi.'
        }
      }
    })
  );
  app.use(
    '/api/v1/system-settings/backups',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 20,
      skip: (req) => req.method !== 'POST',
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        error: {
          code: 'RATE_LIMITED',
          message: 'Terlalu banyak permintaan pembuatan backup. Silakan coba beberapa saat lagi.'
        }
      }
    })
  );
  app.use(
    ['/api/v1/system-settings/test-whatsapp', '/api/v1/system-settings/test-email'],
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 20,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        error: {
          code: 'RATE_LIMITED',
          message: 'Terlalu banyak permintaan uji gateway. Silakan coba beberapa saat lagi.'
        }
      }
    })
  );
  app.use(
    ['/api/v1/verify', '/api/v1/portal/access'],
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 120,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        error: {
          code: 'RATE_LIMITED',
          message: 'Terlalu banyak permintaan verifikasi. Silakan coba beberapa saat lagi.'
        }
      }
    })
  );
}

app.get('/api/v1/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'PT Upaya Riksa Daya API',
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

app.get('/api/v1/ready', async (req, res) => {
  const checks = {
    database: { status: 'error' },
    storage: { status: 'error' }
  };

  try {
    checks.database = await checkDatabaseHealth();
  } catch (err) {
    checks.database = { status: 'error', message: String(err?.message || 'DB unreachable') };
  }

  try {
    await fs.mkdir(env.storageDir, { recursive: true });
    await fs.access(env.storageDir, fsConstants.R_OK | fsConstants.W_OK);
    checks.storage = { status: 'ok' };
  } catch (err) {
    checks.storage = { status: 'error', message: String(err?.message || 'Storage inaccessible') };
  }

  const allReady = checks.database.status === 'ok' && checks.storage.status === 'ok';
  if (!allReady) {
    logger.warn('health.readiness_degraded', { requestId: req.requestId, checks });
  }
  return res.status(allReady ? 200 : 503).json({
    status: allReady ? 'ready' : 'degraded',
    checks,
    timestamp: new Date().toISOString()
  });
});

app.get('/api/v1/metrics', authenticate, authorize('ADMIN_SISTEM'), (_req, res) => {
  return res.json(getMetricsSnapshot({ databasePool: getPoolStats() }));
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/clients', clientRoutes);
app.use('/api/v1/objects', objectRoutes);
app.use('/api/v1/equipment-types', equipmentTypeRoutes);
app.use('/api/v1/inspectors', inspectorRoutes);
app.use('/api/v1/orders', orderRoutes);
app.use('/api/v1/schedules', scheduleRoutes);
app.use('/api/v1/inspections', inspectionRoutes);
app.use('/api/v1/bap', bapRoutes);
app.use('/api/v1/lhpp', lhppRoutes);
app.use('/api/v1/lhpp-templates', lhppTemplateRoutes);
app.use('/api/v1/suket', suketRoutes);
app.use('/api/v1/reminders', reminderRoutes);
app.use('/api/v1/portal', portalRoutes);
app.use('/api/v1/distributions', distributionRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/issues', operationalIssueRoutes);
app.use('/api/v1/audit-logs', auditRoutes);
app.use('/api/v1/dashboard', dashboardAndFileRoutes);
app.use('/api/v1/search', searchRoutes);
app.use('/api/v1/verify', verifyRoutes);
app.use('/api/v1/system-settings', systemSettingsRoutes);

app.use(notFound);
app.use(errorHandler);

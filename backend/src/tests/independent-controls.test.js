import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../middleware/error-handler.js';
import { logger } from '../services/logger.js';

const read = file => readFileSync(new URL('../../../' + file, import.meta.url), 'utf8');

describe('Operational privacy and reproducible builds', () => {
  it('keeps portal credentials and search terms out of error logs', () => {
    const capture = vi.spyOn(logger, 'error').mockImplementation(() => {});
    try {
      const res = { status: () => res, json: vi.fn() };
      errorHandler(new Error('database unavailable'), {
        originalUrl: '/api/v1/portal/access/private-token?q=private-search', method: 'GET'
      }, res);
      expect(capture.mock.calls[0][1].path).toBe('/api/v1/portal/access/:token');
      expect(JSON.stringify(capture.mock.calls)).not.toContain('private-');
    } finally {
      capture.mockRestore();
    }
  });

  it('does not include raw request targets in the proxy or SPA access log', () => {
    for (const file of ['deploy/nginx/urd.conf','deploy/nginx/urd-staging-http.conf','deploy/Dockerfile.frontend']) {
      const config = read(file);
      expect(config).toContain('log_format urd_safe');
      expect(config).toContain('access_log /var/log/nginx/access.log urd_safe');
      const format = config.split('log_format urd_safe')[1].split(';')[0];
      expect(format).not.toMatch(/\$(request\b|request_uri|uri|args|http_referer)/);
    }
  });

  it('excludes local dependencies, secrets and stored documents from the Docker context', () => {
    const patterns = read('.dockerignore').split('\n');
    for (const value of ['**/node_modules','**/.env*','storage','backend/storage','.local','.git','**/dist']) {
      expect(patterns).toContain(value);
    }
    expect(patterns).not.toContain('**/storage');
  });
});

describe('Vitest database guard', () => {
  it('rejects non-test databases before opening a connection', async () => {
    const { assertTestDatabase } = await import('./test-database.js');
    for (const name of ['urd_prod','urd_dev','latest','testing_prod','urd_test?database=urd_dev']) {
      expect(() => assertTestDatabase('postgres://localhost/' + name)).toThrow(/TEST_DATABASE_URL/);
    }
    expect(() => assertTestDatabase('postgres://localhost/urd_test?sslmode=disable')).not.toThrow();
  });
});

it('requires explicit trust for remote development origins', async () => {
  const { env } = await import('../config/env.js');
  const { app } = await import('../app.js');
  const { default: request } = await import('supertest');
  const previous = env.nodeEnv;
  try {
    env.nodeEnv = 'development';
    await request(app).get('/api/v1/health').set('Origin', 'https://qa.ngrok.example.test').expect(403);
    await request(app).get('/api/v1/health').set('Origin', 'http://127.0.0.1:5173').expect(200);
  } finally {
    env.nodeEnv = previous;
  }
});

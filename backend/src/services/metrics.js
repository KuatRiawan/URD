const MAX_LATENCY_SAMPLES = 500;

const state = {
  startedAt: Date.now(),
  http: {
    total: 0,
    s2xx: 0,
    s3xx: 0,
    s4xx: 0,
    s5xx: 0,
    authFailures: 0,
    latencyMsSamples: []
  },
  notifications: {
    emailSent: 0,
    emailSimulated: 0,
    emailFailed: 0,
    emailDeduplicated: 0,
    waSent: 0,
    waSimulated: 0,
    waFailed: 0,
    waDeduplicated: 0
  },
  uploads: {
    rejected: 0
  },
  docx: {
    generated: 0,
    failed: 0
  }
};

export function recordHttpMetric({ statusCode, durationMs, path }) {
  state.http.total += 1;
  if (statusCode >= 500) state.http.s5xx += 1;
  else if (statusCode >= 400) state.http.s4xx += 1;
  else if (statusCode >= 300) state.http.s3xx += 1;
  else state.http.s2xx += 1;

  if ((statusCode === 401 || statusCode === 403) && String(path || '').includes('/auth/')) {
    state.http.authFailures += 1;
  }

  if (typeof durationMs === 'number' && Number.isFinite(durationMs)) {
    state.http.latencyMsSamples.push(Math.round(durationMs * 100) / 100);
    if (state.http.latencyMsSamples.length > MAX_LATENCY_SAMPLES) {
      state.http.latencyMsSamples.shift();
    }
  }
}

export function recordNotificationMetric(channel, outcome) {
  const prefix = channel === 'EMAIL' ? 'email' : 'wa';
  const key = `${prefix}${outcome}`;
  if (Object.hasOwn(state.notifications, key)) {
    state.notifications[key] += 1;
  }
}

export function recordUploadRejected() {
  state.uploads.rejected += 1;
}

export function recordDocxMetric(success) {
  if (success) state.docx.generated += 1;
  else state.docx.failed += 1;
}

function quantile(sorted, q) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * q) - 1));
  return sorted[idx];
}

export function getMetricsSnapshot(extra = {}) {
  const samples = [...state.http.latencyMsSamples].sort((a, b) => a - b);
  const mem = process.memoryUsage();
  return {
    uptimeSec: Math.round((Date.now() - state.startedAt) / 1000),
    memoryMb: {
      rss: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      heapUsed: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
      heapTotal: Math.round((mem.heapTotal / 1024 / 1024) * 10) / 10
    },
    http: {
      total: state.http.total,
      s2xx: state.http.s2xx,
      s3xx: state.http.s3xx,
      s4xx: state.http.s4xx,
      s5xx: state.http.s5xx,
      authFailures: state.http.authFailures,
      latencyMs: {
        sampleCount: samples.length,
        p50: quantile(samples, 0.5),
        p95: quantile(samples, 0.95),
        p99: quantile(samples, 0.99),
        max: samples.length ? samples[samples.length - 1] : 0
      }
    },
    notifications: { ...state.notifications },
    uploads: { ...state.uploads },
    docx: { ...state.docx },
    ...extra
  };
}

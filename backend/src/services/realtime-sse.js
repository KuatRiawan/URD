const HEARTBEAT_INTERVAL_MS = 25000;
const MAX_CONNECTIONS_PER_USER = 5;

const clientsByUser = new Map();

function writeFrame(res, chunk) {
  if (!res || res.writableEnded || res.destroyed) return false;
  res.write(chunk);
  return true;
}

export function getActiveSseClientCount() {
  let total = 0;
  for (const set of clientsByUser.values()) {
    total += set.size;
  }
  return total;
}

export function registerSseClient(userId, res) {
  const key = String(userId);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let userSet = clientsByUser.get(key);
  if (!userSet) {
    userSet = new Set();
    clientsByUser.set(key, userSet);
  }

  // Batasi jumlah koneksi per pengguna dengan menutup yang paling lama.
  while (userSet.size >= MAX_CONNECTIONS_PER_USER) {
    const oldest = userSet.values().next().value;
    if (!oldest) break;
    oldest.cleanup();
    try {
      oldest.res.end();
    } catch {
      // Abaikan galat saat menutup koneksi lama
    }
  }

  let cleaned = false;
  const entry = { res, heartbeat: null, cleanup: () => {} };

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (entry.heartbeat) {
      clearInterval(entry.heartbeat);
      entry.heartbeat = null;
    }
    const set = clientsByUser.get(key);
    if (set) {
      set.delete(entry);
      if (set.size === 0) clientsByUser.delete(key);
    }
  };
  entry.cleanup = cleanup;
  userSet.add(entry);

  try {
    writeFrame(res, 'retry: 4000\n\nevent: connected\ndata: {"ok":true}\n\n');
  } catch {
    cleanup();
    return cleanup;
  }

  entry.heartbeat = setInterval(() => {
    try {
      if (!writeFrame(res, ': ping\n\n')) cleanup();
    } catch {
      cleanup();
    }
  }, HEARTBEAT_INTERVAL_MS);
  entry.heartbeat.unref?.();

  return cleanup;
}

export function publishUserEvent(userId, eventName, payload) {
  const userSet = clientsByUser.get(String(userId));
  if (!userSet || userSet.size === 0) return 0;

  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  let delivered = 0;

  for (const entry of [...userSet]) {
    try {
      if (writeFrame(entry.res, frame)) {
        delivered += 1;
      } else {
        entry.cleanup();
      }
    } catch {
      entry.cleanup();
    }
  }

  return delivered;
}

export function closeAllSseConnections() {
  for (const userSet of [...clientsByUser.values()]) {
    for (const entry of [...userSet]) {
      entry.cleanup();
      try {
        if (!entry.res.writableEnded && !entry.res.destroyed) {
          entry.res.end();
        }
      } catch {
        // Abaikan galat saat shutdown
      }
    }
  }
  clientsByUser.clear();
}

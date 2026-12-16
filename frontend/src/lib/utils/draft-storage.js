// Draf form riksa uji disimpan lokal di perangkat Inspector sebagai pengaman bila koneksi terputus.
const keyFor = (userId, inspectionId) => `urd:inspection-draft:${userId}:${inspectionId}`;

export function saveLocalDraft(userId, inspectionId, draft) {
  if (!userId) return;
  try {
    localStorage.setItem(keyFor(userId, inspectionId), JSON.stringify({ ...draft, savedAt: Date.now() }));
  } catch {
    // Penyimpanan penuh atau diblokir: abaikan, draf server tetap menjadi sumber utama.
  }
}

export function loadLocalDraft(userId, inspectionId) {
  if (!userId) return null;
  try {
    const raw = localStorage.getItem(keyFor(userId, inspectionId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearLocalDraft(userId, inspectionId) {
  if (!userId) return;
  try {
    localStorage.removeItem(keyFor(userId, inspectionId));
  } catch {
    // diabaikan
  }
}

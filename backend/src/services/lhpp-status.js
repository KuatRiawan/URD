// Status distribusi tetap mewakili LHPP yang telah disahkan.
export const publishedLhppStatuses = Object.freeze([
  'FINAL', 'TERBIT', 'MENUNGGU_DISTRIBUSI_ADMIN', 'DISTRIBUSI_PROSES', 'SELESAI_DISTRIBUSI'
]);

export const isPublishedLhpp = status => publishedLhppStatuses.includes(status);
// Hanya konstanta internal, tanpa input dari permintaan.
export const publishedLhppSql = publishedLhppStatuses.map(status => `'${status}'`).join(', ');

// Status distribusi tetap mewakili LHPP yang telah disahkan.
export const publishedLhppStatuses = Object.freeze([
  'FINAL', 'TERBIT', 'MENUNGGU_DISTRIBUSI_ADMIN', 'DISTRIBUSI_PROSES', 'SELESAI_DISTRIBUSI'
]);

export const isPublishedLhpp = status => publishedLhppStatuses.includes(status);
// Hanya konstanta internal, tanpa input dari permintaan.
export const publishedLhppSql = publishedLhppStatuses.map(status => `'${status}'`).join(', ');

const legacySubmittedToAdminSql = `l.status = 'SIAP_PREVIEW' AND (
  l.submitted_to_admin_at IS NOT NULL OR EXISTS (
    SELECT 1 FROM lhpp_revisions legacy
    WHERE legacy.lhpp_id = l.id AND legacy.version = l.version
      AND legacy.action = 'SUBMIT_FINALIZATION'
  )
)`;
export const reviewStatusSql = `CASE WHEN ${legacySubmittedToAdminSql}
  THEN 'MENUNGGU_REVIEW_ADMIN' ELSE l.status END`;

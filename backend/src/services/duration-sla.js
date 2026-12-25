const JAKARTA_TZ = 'Asia/Jakarta';
const jakartaDateFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: JAKARTA_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

/**
 * Normalizes any Date or ISO string to an unambiguous YYYY-MM-DD calendar date in Asia/Jakarta.
 * Plain YYYY-MM-DD strings are treated as canonical calendar dates without local-timezone drift.
 */
export function toJakartaDateKey(value) {
  if (!value) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return jakartaDateFmt.format(d);
}

/**
 * Exact calendar-day delta (endKey - startKey) in Asia/Jakarta.
 */
export function diffJakartaDays(startVal, endVal) {
  const startKey = toJakartaDateKey(startVal);
  const endKey = toJakartaDateKey(endVal);
  if (!startKey || !endKey) return null;
  const startUtc = Date.parse(`${startKey}T00:00:00Z`);
  const endUtc = Date.parse(`${endKey}T00:00:00Z`);
  return Math.round((endUtc - startUtc) / 86400000);
}

/**
 * Calculates Inspector LHPP processing duration from ACTUAL inspection date (`inspectedAt`)
 * until submission to Admin Kantor (`submittedToAdminAt`).
 * If LHPP is returned for revision, the Inspector clock continues running (does NOT stay frozen
 * at first submission).
 *
 * Separated metrics returned:
 * - totalProcessDays  : total elapsed calendar days from inspection to latest completion (or now)
 * - initialDays       : days from inspection to first submission (or now)
 * - totalRevisionDays : sum of days spent across all revision periods
 * - openRevisionDays  : days elapsed in the currently open revision period (0 if none)
 *
 * Thresholds (Asia/Jakarta):
 * - 1-10 days  => NORMAL (green)
 * - 11-20 days => PERLU_PERHATIAN (yellow)
 * - > 20 days  => TERLAMBAT (red)
 */
const REVISION_STATUS_SET = new Set(['REVISI_INSPECTOR', 'DIKEMBALIKAN', 'PERLU_REVISI']);

export function computeInspectorDuration({
  inspectedAt,
  submittedToAdminAt,
  firstSubmittedAt = null,
  status = null,
  lastReturnedAt = null,
  revisions = [],
  now = new Date()
} = {}) {
  if (!inspectedAt) {
    return {
      status: 'BELUM_DIMULAI',
      label: 'Belum Dimulai',
      color: 'neutral',
      days: null,
      totalProcessDays: null,
      initialDays: null,
      totalRevisionDays: 0,
      openRevisionDays: 0,
      hasOpenRevision: false,
      stopped: false,
      startedAt: null,
      stoppedAt: null,
      firstSubmittedAt: firstSubmittedAt ? toJakartaDateKey(firstSubmittedAt) : null,
      lastReturnedAt: lastReturnedAt ? toJakartaDateKey(lastReturnedAt) : null,
      resubmittedAt: null,
      revisionPeriods: []
    };
  }

  const effectiveFirstSubmit = firstSubmittedAt || submittedToAdminAt || null;
  const rawInit = diffJakartaDays(inspectedAt, effectiveFirstSubmit || now);
  const initialDays = rawInit === null ? null : rawInit <= 0 ? 1 : rawInit;

  // Extract separate revision periods without erasing initial submission duration
  const revisionPeriods = [];
  const sortedRevs = [...(revisions || [])].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
  let openRevision = null;
  let latestReturnedAt = lastReturnedAt || null;
  let latestResubmittedAt = null;
  for (const rev of sortedRevs) {
    const act = String(rev.action || '');
    if (['ADMIN_RETURNED_FOR_REVISION', 'AK3_RETURNED', 'RETURNED'].includes(act)) {
      if (openRevision) {
        const revDiff = diffJakartaDays(openRevision.returnedAt, rev.created_at);
        openRevision.resubmittedAt = rev.created_at;
        openRevision.days = revDiff === null ? null : revDiff <= 0 ? 1 : revDiff;
        openRevision.isOpen = false;
        revisionPeriods.push(openRevision);
      }
      latestReturnedAt = rev.created_at;
      openRevision = {
        returnedAt: rev.created_at,
        resubmittedAt: null,
        reason: rev.note || null,
        days: null,
        isOpen: true
      };
    } else if (
      openRevision &&
      ['SUBMITTED_TO_ADMIN', 'SUBMIT_FINALIZATION', 'RESUBMITTED_TO_ADMIN'].includes(act)
    ) {
      openRevision.resubmittedAt = rev.created_at;
      latestResubmittedAt = rev.created_at;
      const revDiff = diffJakartaDays(openRevision.returnedAt, rev.created_at);
      openRevision.days = revDiff === null ? null : revDiff <= 0 ? 1 : revDiff;
      openRevision.isOpen = false;
      revisionPeriods.push(openRevision);
      openRevision = null;
    } else if (['RESUBMITTED_TO_ADMIN'].includes(act)) {
      latestResubmittedAt = rev.created_at;
    }
  }

  const statusSaysRevision = REVISION_STATUS_SET.has(status);
  if (openRevision) {
    const revDiff = diffJakartaDays(openRevision.returnedAt, now);
    openRevision.days = revDiff === null ? null : revDiff <= 0 ? 1 : revDiff;
    openRevision.isOpen = true;
    revisionPeriods.push(openRevision);
  } else if (statusSaysRevision) {
    const fallbackStart = latestReturnedAt || submittedToAdminAt || effectiveFirstSubmit || inspectedAt;
    const revDiff = diffJakartaDays(fallbackStart, now);
    revisionPeriods.push({
      returnedAt: fallbackStart,
      resubmittedAt: null,
      reason: null,
      days: revDiff === null ? null : revDiff <= 0 ? 1 : revDiff,
      isOpen: true
    });
    latestReturnedAt = fallbackStart;
  }

  const openPeriod = revisionPeriods.find((p) => p.isOpen) || null;
  const hasOpenRevision = Boolean(openPeriod) || statusSaysRevision;
  const openRevisionDays = openPeriod?.days || 0;
  const totalRevisionDays = revisionPeriods.reduce((sum, p) => sum + (Number(p.days) || 0), 0);
  const processEndPoint = hasOpenRevision || !effectiveFirstSubmit
    ? now
    : (latestResubmittedAt || submittedToAdminAt || effectiveFirstSubmit);
  const rawTotalProcess = diffJakartaDays(inspectedAt, processEndPoint);
  const totalProcessDays = rawTotalProcess === null ? null : rawTotalProcess <= 0 ? 1 : rawTotalProcess;

  // Clock only stops when submitted and NOT currently open for revision.
  const isStopped = Boolean(effectiveFirstSubmit) && !hasOpenRevision;
  const effectiveInspectorDays = effectiveFirstSubmit
    ? (initialDays || 0) + totalRevisionDays
    : initialDays;
  const days = hasOpenRevision
    ? Math.max(effectiveInspectorDays || 0, openRevisionDays)
    : effectiveInspectorDays;

  // Day 1-10: green; Day 11-20: yellow; Day > 20: red
  let slaStatus = 'NORMAL';
  let label = 'Normal';
  let color = 'green';
  if (days !== null && days > 20) {
    slaStatus = 'TERLAMBAT';
    label = 'Terlambat';
    color = 'red';
  } else if (days !== null && days >= 11) {
    slaStatus = 'PERLU_PERHATIAN';
    label = 'Perlu Perhatian';
    color = 'yellow';
  }

  return {
    status: slaStatus,
    label,
    color,
    days,
    totalProcessDays,
    initialDays,
    totalRevisionDays,
    openRevisionDays,
    hasOpenRevision,
    stopped: isStopped,
    startedAt: toJakartaDateKey(inspectedAt),
    stoppedAt: isStopped ? toJakartaDateKey(latestResubmittedAt || submittedToAdminAt || effectiveFirstSubmit) : null,
    firstSubmittedAt: effectiveFirstSubmit ? toJakartaDateKey(effectiveFirstSubmit) : null,
    lastReturnedAt: latestReturnedAt ? toJakartaDateKey(latestReturnedAt) : null,
    resubmittedAt: latestResubmittedAt ? toJakartaDateKey(latestResubmittedAt) : null,
    revisionPeriods
  };
}

/**
 * Calculates Admin distribution / Disnaker process elapsed days from ACTUAL dispatch date (`sentAt`).
 * Thresholds (Asia/Jakarta):
 * - 1-20 days  => NORMAL (green)
 * - 21-30 days => PERLU_PERHATIAN (yellow)
 * - >= 31 days => TERLAMBAT (red)
 */
function computeDistributionDurationWithThresholds({
  sentAt,
  status = 'BELUM_DIKIRIM',
  completedAt = null,
  now = new Date(),
  warningDays,
  lateDays
} = {}) {
  if (!sentAt || status === 'BELUM_DIKIRIM') {
    return {
      status: 'BELUM_DIKIRIM',
      label: 'Belum Dikirim',
      color: 'neutral',
      days: null,
      stopped: false,
      sentAt: null,
      stoppedAt: null
    };
  }

  const isCompleted = status === 'DITERIMA';
  const endRef = isCompleted && completedAt ? completedAt : now;
  const rawDiff = diffJakartaDays(sentAt, endRef);
  const days = rawDiff === null ? null : rawDiff <= 0 ? 1 : rawDiff;

  let slaStatus = 'NORMAL';
  let label = 'Normal';
  let color = 'green';
  if (days !== null && days > lateDays) {
    slaStatus = 'TERLAMBAT';
    label = 'Terlambat';
    color = 'red';
  } else if (days !== null && days > warningDays) {
    slaStatus = 'PERLU_PERHATIAN';
    label = 'Perlu Perhatian';
    color = 'yellow';
  }

  return {
    status: slaStatus,
    label,
    color,
    days,
    stopped: isCompleted,
    sentAt: toJakartaDateKey(sentAt),
    stoppedAt: isCompleted ? toJakartaDateKey(endRef) : null
  };
}

export function computeDistributionDuration(options = {}) {
  return computeDistributionDurationWithThresholds({
    ...options,
    warningDays: 20,
    lateDays: 30
  });
}

/**
 * Calculates Dinas distribution duration from the Admin-entered actual dispatch date.
 * Thresholds (Asia/Jakarta): 1-30 days green, 31-60 days yellow, and >60 days red.
 */
export function computeDinasDistributionDuration(options = {}) {
  return computeDistributionDurationWithThresholds({
    ...options,
    warningDays: 30,
    lateDays: 60
  });
}

/**
 * Calculates Disnaker Suket / Certificate issuance duration from `submittedDate`
 * until `issuedDate` (or `now` while still in process).
 * Thresholds (Asia/Jakarta):
 * - 1-20 days  => NORMAL (green)
 * - 21-30 days => PERLU_PERHATIAN (yellow)
 * - >= 31 days => TERLAMBAT (red)
 */
export function computeSuketProcessDuration({
  submittedDate,
  issuedDate = null,
  status = 'BERKAS_DISIAPKAN',
  updatedAt = null,
  now = new Date()
} = {}) {
  if (!submittedDate) {
    return {
      status: 'BELUM_DIAJUKAN',
      label: 'Belum Diajukan',
      color: 'neutral',
      days: null,
      stopped: false,
      startedAt: null,
      stoppedAt: null
    };
  }

  const isIssued = Boolean(issuedDate) || status === 'TERBIT';
  const endPoint = issuedDate || (status === 'TERBIT' && updatedAt ? updatedAt : now);
  const rawDiff = diffJakartaDays(submittedDate, endPoint);
  const days = rawDiff === null ? null : rawDiff <= 0 ? 1 : rawDiff;

  let slaStatus = 'NORMAL';
  let label = 'Normal';
  let color = 'green';
  if (days !== null && days > 30) {
    slaStatus = 'TERLAMBAT';
    label = 'Terlambat';
    color = 'red';
  } else if (days !== null && days >= 21) {
    slaStatus = 'PERLU_PERHATIAN';
    label = 'Perlu Perhatian';
    color = 'yellow';
  }

  return {
    status: slaStatus,
    label,
    color,
    days,
    stopped: isIssued,
    startedAt: toJakartaDateKey(submittedDate),
    stoppedAt: isIssued ? toJakartaDateKey(endPoint) : null
  };
}

/**
 * Computes clear distribution state distinguishing client-only, dinas-only, both, in-progress, and done.
 */
export function computeDistributionPhase(row = {}) {
  const isApproved = [
    'MENUNGGU_DISTRIBUSI_ADMIN',
    'DISTRIBUSI_PROSES',
    'SELESAI_DISTRIBUSI',
    'FINAL',
    'TERBIT'
  ].includes(row.status);

  if (!isApproved) {
    return {
      code: 'BELUM_SIAP_DISTRIBUSI',
      label: 'Menunggu Pengesahan',
      isComplete: false
    };
  }

  const reqClient = row.requires_client_distribution !== false;
  const reqDinas = row.requires_dinas_distribution !== false;
  const clientSt = row.client_distribution_status || 'BELUM_DIKIRIM';
  const dinasSt = row.dinas_distribution_status || 'BELUM_DIKIRIM';

  const clientSent = reqClient && ['DIKIRIM', 'DITERIMA'].includes(clientSt);
  const dinasSent = reqDinas && ['DIKIRIM', 'DITERIMA'].includes(dinasSt);
  const clientDone = !reqClient || clientSt === 'DITERIMA';
  const dinasDone = !reqDinas || dinasSt === 'DITERIMA';

  if (clientDone && dinasDone && (clientSent || dinasSent || row.status === 'SELESAI_DISTRIBUSI')) {
    return { code: 'SELESAI_DISTRIBUSI', label: 'Distribusi Selesai', isComplete: true };
  }
  if (clientSent && dinasSent) {
    return { code: 'DIKIRIM_KEDUANYA', label: 'Dikirim ke Klien & Dinas', isComplete: false };
  }
  if (clientSent) {
    return { code: 'DIKIRIM_KLIEN', label: 'Sudah Dikirim ke Klien', isComplete: false };
  }
  if (dinasSent) {
    return { code: 'DIKIRIM_DINAS', label: 'Sudah Dikirim ke Dinas', isComplete: false };
  }
  if (clientSt === 'DALAM_PROSES' || dinasSt === 'DALAM_PROSES') {
    return { code: 'DALAM_PROSES', label: 'Distribusi Dalam Proses', isComplete: false };
  }
  return { code: 'BELUM_DIKIRIM', label: 'Disahkan · Belum Dikirim', isComplete: false };
}

/**
 * Builds canonical 10-stage timeline containing only stages relevant/activated for this LHPP.
 */
export function buildLhppTimeline(row = {}, revisions = [], distHistory = []) {
  const stages = [];
  const inspectionDay = row.inspection_general_data?.inspection_date || row.inspected_at;
  if (inspectionDay) {
    stages.push({
      key: 'INSPECTION_STARTED',
      step: 1,
      label: 'Pemeriksaan dimulai',
      at: inspectionDay,
      actor: row.inspector_name || null,
      done: true
    });
  }
  const submittedAt = row.submitted_to_admin_at || row.first_submitted_at;
  if (submittedAt) {
    stages.push({
      key: 'INSPECTOR_SUBMITTED',
      step: 2,
      label: 'Inspector mengirim LHPP',
      at: submittedAt,
      actor: row.inspector_name || null,
      done: true
    });
  }
  if (row.admin_received_at || submittedAt) {
    stages.push({
      key: 'ADMIN_RECEIVED',
      step: 3,
      label: 'Admin menerima LHPP',
      at: row.admin_received_at || submittedAt,
      actor: null,
      done: true
    });
  }
  if (row.admin_reviewed_at) {
    stages.push({
      key: 'ADMIN_REVIEWED',
      step: 4,
      label:
        row.admin_review_status === 'REVISI'
          ? 'Admin mengembalikan LHPP untuk revisi'
          : 'Admin menyelesaikan review',
      at: row.admin_reviewed_at,
      actor: row.admin_reviewer_name || null,
      note: row.admin_review_notes || row.review_notes || null,
      done: row.admin_review_status === 'DISETUJUI'
    });
  }
  if (row.forwarded_to_ak3_at || row.specialist_ak3_id) {
    stages.push({
      key: 'FORWARDED_TO_AK3',
      step: 5,
      label: 'LHPP diteruskan ke Ahli K3 Spesialis',
      at: row.forwarded_to_ak3_at || row.admin_reviewed_at,
      actor: row.admin_reviewer_name || null,
      done: Boolean(row.forwarded_to_ak3_at)
    });
  }
  if (row.ak3_approved_at || row.ak3_approval_status === 'DIKEMBALIKAN') {
    stages.push({
      key: 'AK3_APPROVED',
      step: 6,
      label:
        row.ak3_approval_status === 'DIKEMBALIKAN'
          ? 'Ahli K3 Spesialis mengembalikan LHPP'
          : 'Ahli K3 Spesialis mengesahkan LHPP',
      at: row.ak3_approved_at || row.updated_at,
      actor: row.ak3_approver_name || row.specialist_ak3_name || null,
      note: row.ak3_notes || null,
      done: row.ak3_approval_status === 'DISETUJUI'
    });
  }
  if (row.admin_final_received_at || ['FINAL', 'TERBIT', 'MENUNGGU_DISTRIBUSI_ADMIN', 'DISTRIBUSI_PROSES', 'SELESAI_DISTRIBUSI'].includes(row.status)) {
    stages.push({
      key: 'ADMIN_FINAL_RECEIVED',
      step: 7,
      label: 'Admin menerima dokumen final',
      at: row.admin_final_received_at || row.ak3_approved_at || row.finalized_at,
      actor: null,
      done: true
    });
  }
  if (row.requires_client_distribution !== false && (row.client_sent_at || row.client_distribution_status !== 'BELUM_DIKIRIM')) {
    stages.push({
      key: 'SENT_TO_CLIENT',
      step: 8,
      label: 'Admin mengirim kepada klien',
      at: row.client_sent_at,
      status: row.client_distribution_status,
      referenceNo: row.client_reference_no || null,
      done: ['DIKIRIM', 'DITERIMA'].includes(row.client_distribution_status)
    });
  }
  if (row.requires_dinas_distribution !== false && (row.dinas_sent_at || row.dinas_distribution_status !== 'BELUM_DIKIRIM')) {
    stages.push({
      key: 'SENT_TO_DINAS',
      step: 9,
      label: 'Admin mengirim kepada dinas',
      at: row.dinas_sent_at,
      status: row.dinas_distribution_status,
      referenceNo: row.dinas_reference_no || null,
      done: ['DIKIRIM', 'DITERIMA'].includes(row.dinas_distribution_status)
    });
  }
  if (row.status === 'SELESAI_DISTRIBUSI' || row.distribution_completed_at) {
    stages.push({
      key: 'DISTRIBUTION_COMPLETED',
      step: 10,
      label: 'Distribusi selesai',
      at: row.distribution_completed_at || row.updated_at,
      done: true
    });
  }

  return {
    stages,
    revisionCount: (revisions || []).filter((r) =>
      ['ADMIN_RETURNED_FOR_REVISION', 'AK3_RETURNED', 'RETURNED'].includes(r.action)
    ).length,
    distributionEvents: (distHistory || []).length
  };
}

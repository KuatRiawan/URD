// Only queues that this role can act on. SidebarNav sums visible children for the parent.
export function buildActionCounts(role, summary, queue) {
  const metrics = summary?.metrics || {};
  const pipeline = metrics.documentPipeline || {};
  const queued = type => queue?.items?.filter(item => item.type === type).length || 0;
  const counts = {};
  const system = role === 'ADMIN_SISTEM';
  const office = role === 'ADMIN_KANTOR' || system;
  const marketing = role === 'MARKETING' || system;
  const manager = ['PIMPINAN', 'MANAGER'].includes(role);
  const field = ['INSPECTOR', 'AHLI_K3'].includes(role);
  const add = (path, count) => {
    if (Number(count) > 0) counts[path] = Number(count);
  };

  if (marketing || manager) {
    add('/app/schedule?status=UNSCHEDULED', metrics.awaitingScheduleOrders);
    add('/app/schedule?status=UNASSIGNED', metrics.unassignedSchedules ?? pipeline.unassigned_schedules);
  }
  if (field) {
    const pending = summary?.assignedUnits?.filter(unit =>
      !unit.inspection_submitted_by_another &&
      (['DIKEMBALIKAN', 'REVISI_INSPECTOR', 'PERLU_REVISI'].includes(unit.lhpp_status) ||
        ((!unit.lhpp_status || unit.lhpp_status === 'DRAF') &&
          !['SELESAI', 'DIBATALKAN'].includes(unit.unit_status) && unit.inspection_status !== 'TERKIRIM'))
    );
    const approvals = summary?.pendingAk3Approvals?.length || 0;
    add('/app/dashboard', (pending?.length || 0) + approvals);
    add('/app/lhpp?status=REVISI_INSPECTOR', metrics.lhppReturned ?? metrics.returnedLhpp);
    add('/app/lhpp?status=MENUNGGU_PENGESAHAN_AK3', approvals);
    add('/app/bap?status=DRAF', metrics.bapDraft ?? metrics.draftBap);
  }
  if (office || manager) {
    add('/app/lhpp?status=MENUNGGU_REVIEW_ADMIN', metrics.lhppWaitingAdminReview ?? metrics.lhppWaitingReview);
    add('/app/lhpp?status=MENUNGGU_DISTRIBUSI_ADMIN', metrics.lhppWaitingDistribution);
    add(
      '/app/suket?stage=SIAP_AJUKAN',
      Number(metrics.suketUnregistered ?? pipeline.suket_unregistered ?? queued('SUKET_RECORDING')) +
        Number(metrics.suketDraft ?? pipeline.suket_draft ?? 0)
    );
    add('/app/suket?stage=BELUM_BAYAR', metrics.suketUnpaid ?? pipeline.suket_unpaid);
    add('/app/suket?stage=SIAP_KIRIM', metrics.suketReadyToSend ?? pipeline.suket_ready_to_send);
  }
  if (manager) {
    add('/app/lhpp?status=REVISI_INSPECTOR', metrics.lhppReturned ?? metrics.returnedLhpp);
    add('/app/lhpp?status=MENUNGGU_PENGESAHAN_AK3', metrics.lhppWaitingAk3);
    add('/app/bap?status=DRAF', metrics.bapDraft ?? metrics.draftBap);
  }
  if (system || manager) {
    add('/app/distributions?status=SIAP_DIKIRIM', metrics.distPending ?? pipeline.dist_pending ?? queued('DOCUMENT_DISTRIBUTION'));
  }
  if (marketing || office || manager) {
    add('/app/issues?tab=ACTION_NEEDED', metrics.openIssues);
    add('/app/reminders?tab=expiring', metrics.pendingFollowups ?? metrics.suketExpiring30d ?? queued('SUKET_EXPIRING'));
  }
  if (office || manager) {
    add(
      '/app/reminders?tab=calibration',
      metrics.calibrationNeedsAttention ??
        (Number(metrics.calibrationExpired || 0) + Number(metrics.calibrationExpiring30d || 0))
    );
  }
  if (system) {
    const expiring = Number(metrics.expiringSkpCount || 0) + Number(metrics.expiredSkpCount || 0);
    add('/app/schedule?tab=skp', expiring);
    add('/app/reminders?tab=skp', expiring);
  }
  return counts;
}

import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Bell, BellRinging, BellSlash, Check, Checks, PaperPlaneTilt } from '@phosphor-icons/react';
import { EmptyState, ErrorBanner, LoadingState, PaginationBar } from '../../components/feedback/StateViews.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { useToast } from '../../components/ui/FeedbackProvider.jsx';
import { api } from '../../lib/api/axios.js';
import { formatDateTime } from '../../lib/utils/format.js';
import {
  getCurrentPushSubscription,
  getNotificationPermission,
  isIosBrowserNeedingInstall,
  isPushSupported,
  subscribeDevicePush,
  unsubscribeDevicePush
} from '../../lib/utils/web-push.js';

export function NotificationsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pushState, setPushState] = useState({
    supported: isPushSupported(),
    iosNeedsInstall: isIosBrowserNeedingInstall(),
    permission: getNotificationPermission(),
    serverEnabled: false,
    subscribed: false,
    busy: false
  });

  const refreshPushState = useCallback(async () => {
    const supported = isPushSupported();
    const iosNeedsInstall = isIosBrowserNeedingInstall();
    const permission = getNotificationPermission();
    try {
      const [cfgRes, currentSub] = await Promise.all([
        api.get('/notifications/push/config').catch(() => ({ data: { enabled: false } })),
        supported ? getCurrentPushSubscription() : Promise.resolve(null)
      ]);
      setPushState({
        supported,
        iosNeedsInstall,
        permission,
        serverEnabled: Boolean(cfgRes.data?.enabled),
        subscribed: Boolean(currentSub) && permission === 'granted',
        busy: false
      });
    } catch {
      setPushState((prev) => ({ ...prev, supported, iosNeedsInstall, permission, busy: false }));
    }
  }, []);

  const handleEnablePush = async () => {
    setPushState((prev) => ({ ...prev, busy: true }));
    try {
      await subscribeDevicePush(api);
      toast('Notifikasi perangkat berhasil diaktifkan.', 'success');
      try {
        localStorage.setItem('urd_push_prompt_dismissed', '1');
      } catch {
        // ignore storage error
      }
      await refreshPushState();
    } catch (err) {
      toast(err?.response?.data?.error?.message || err?.message || 'Gagal mengaktifkan notifikasi perangkat.', 'error');
      await refreshPushState();
    }
  };

  const handleDisablePush = async () => {
    setPushState((prev) => ({ ...prev, busy: true }));
    try {
      await unsubscribeDevicePush(api);
      toast('Notifikasi perangkat dinonaktifkan.', 'info');
      await refreshPushState();
    } catch {
      toast('Gagal menonaktifkan notifikasi perangkat.', 'error');
      await refreshPushState();
    }
  };

  const handleTestPush = async () => {
    setPushState((prev) => ({ ...prev, busy: true }));
    try {
      const res = await api.post('/notifications/push/test');
      toast(res.data?.message || 'Notifikasi uji dikirim.', 'success');
    } catch (err) {
      toast(err?.response?.data?.error?.message || 'Gagal mengirim notifikasi uji.', 'error');
    } finally {
      setPushState((prev) => ({ ...prev, busy: false }));
    }
  };

  const loadNotifications = useCallback(async (isSilent = false) => {
    if (!isSilent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await api.get('/notifications', { params: { page, limit: 20 } });
      setItems(res.data?.items || []);
      setTotal(Number(res.data?.total || 0));
      setUnreadCount(res.data?.unreadCount || 0);
    } catch (err) {
      if (!isSilent) {
        setError(err.response?.data?.message || 'Gagal memuat daftar notifikasi sistem.');
      }
    } finally {
      if (!isSilent) setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadNotifications();
    refreshPushState();
  }, [loadNotifications, refreshPushState]);

  useEffect(() => {
    if (page !== 1) return undefined;
    const handleRealtime = () => loadNotifications(true);
    window.addEventListener('urd:realtime-notification', handleRealtime);
    return () => window.removeEventListener('urd:realtime-notification', handleRealtime);
  }, [page, loadNotifications]);

  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const handleMarkRead = async (id, link) => {
    if (busyId || markingAll) return;
    setBusyId(id);
    try {
      await api.patch(`/notifications/${id}/read`);
      if (link) {
        navigate(link);
      } else {
        await loadNotifications();
      }
    } catch (err) {
      toast(err.response?.data?.message || 'Gagal menandai notifikasi telah dibaca.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll || busyId) return;
    setMarkingAll(true);
    try {
      await api.post('/notifications/read-all');
      await loadNotifications();
    } catch (err) {
      toast(err.response?.data?.message || 'Gagal menandai semua notifikasi.', 'error');
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pusat Notifikasi Operasional"
        subtitle={`Pemberitahuan penugasan Ahli K3, persetujuan LHPP, dan pengingat jatuh tempo Suket K3 (${unreadCount} belum dibaca).`}
        actions={
          unreadCount > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="md"
              touchFriendly
              icon={Checks}
              onClick={handleMarkAllRead}
              className="w-full sm:w-auto"
            >
              Tandai Semua Dibaca
            </Button>
          )
        }
      />

      {/* Pengaturan Push Notifikasi Perangkat (HP / Desktop) */}
      <div className="bg-white dark:bg-[#151821] rounded-2xl border border-black/[0.06] dark:border-white/[0.08] p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
              pushState.subscribed
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400'
                : 'bg-[#C81E1E]/10 text-[#C81E1E] dark:text-rose-400'
            }`}
          >
            {pushState.subscribed ? (
              <BellRinging size={20} weight="fill" />
            ) : pushState.permission === 'denied' ? (
              <BellSlash size={20} weight="bold" />
            ) : (
              <Bell size={20} weight="bold" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                Notifikasi Push ke HP &amp; Browser
              </p>
              <Badge tone={pushState.subscribed ? 'success' : pushState.permission === 'denied' ? 'danger' : 'neutral'}>
                {pushState.subscribed
                  ? 'Aktif di Perangkat Ini'
                  : !pushState.supported
                  ? 'Tidak Didukung Browser'
                  : !pushState.serverEnabled
                  ? 'Nonaktif di Server'
                  : pushState.permission === 'denied'
                  ? 'Diblokir Browser'
                  : 'Belum Aktif'}
              </Badge>
            </div>
            <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-0.5 leading-relaxed">
              {pushState.iosNeedsInstall
                ? 'Untuk iPhone/iPad: tekan tombol Bagikan (Share) → "Tambah ke Layar Utama", lalu buka aplikasi dari Layar Utama untuk mengaktifkan notifikasi.'
                : !pushState.supported
                ? 'Browser atau perangkat ini belum mendukung Web Push. Anda tetap dapat memantau notifikasi melalui halaman ini.'
                : !pushState.serverEnabled
                ? 'Notifikasi push belum diaktifkan oleh Administrator Sistem pada server ini.'
                : pushState.permission === 'denied'
                ? 'Izin notifikasi diblokir pada browser ini. Buka Pengaturan Situs (ikon gembok di address bar) lalu ubah Notifikasi ke Izinkan.'
                : pushState.subscribed
                ? 'Perangkat ini akan menerima notifikasi tugas, pemeriksaan LHPP, dan pengesahan Ahli K3.'
                : 'Aktifkan agar penugasan baru, revisi LHPP, dan pembaruan operasional langsung muncul sebagai notifikasi di HP Anda.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {pushState.subscribed ? (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                touchFriendly
                icon={PaperPlaneTilt}
                loading={pushState.busy}
                onClick={handleTestPush}
              >
                Uji Notif
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                touchFriendly
                disabled={pushState.busy}
                onClick={handleDisablePush}
              >
                Nonaktifkan
              </Button>
            </>
          ) : (
            pushState.supported &&
            pushState.serverEnabled &&
            !pushState.iosNeedsInstall &&
            pushState.permission !== 'denied' && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                touchFriendly
                icon={BellRinging}
                loading={pushState.busy}
                onClick={handleEnablePush}
              >
                Aktifkan Notifikasi HP
              </Button>
            )
          )}
        </div>
      </div>

      {loading ? (
        <LoadingState label="Memuat notifikasi..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadNotifications} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Belum ada notifikasi"
          description="Seluruh pemberitahuan operasional terkait akun Anda akan muncul di sini."
        />
      ) : (
        <div className="bg-white dark:bg-[#151821] rounded-2xl border border-black/[0.06] dark:border-white/[0.08] divide-y divide-black/[0.05] dark:divide-white/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] overflow-hidden">
          {items.map((item) => {
            const isUnread = !item.read_at;
            return (
              <div
                key={item.id}
                className={`p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                  isUnread ? 'bg-[#C81E1E]/[0.03] dark:bg-rose-950/20' : 'bg-white dark:bg-[#151821]'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`mt-0.5 p-2 rounded-xl shrink-0 ${
                      isUnread ? 'bg-[#C81E1E] text-white shadow-2xs' : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#6E6E73] dark:text-[#98989D]'
                    }`}
                  >
                    <Bell size={18} weight="bold" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-[#1D1D1F] dark:text-[#F5F5F7]">{item.title}</span>
                      {isUnread && <Badge tone="danger">Baru</Badge>}
                      <span className="text-[11px] font-mono text-[#86868B] dark:text-[#8E8E93]">{item.type}</span>
                    </div>
                    <p className="text-xs text-[#6E6E73] dark:text-[#98989D] leading-relaxed">{item.body}</p>
                    <p className="text-[11px] text-[#86868B] dark:text-[#8E8E93]">{formatDateTime(item.created_at)}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {item.link && (
                    <button
                      type="button"
                      disabled={busyId === item.id || markingAll}
                      onClick={() => handleMarkRead(item.id, item.link)}
                      className="min-h-[44px] sm:min-h-0 sm:h-8 rounded-[9px] border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-white/[0.06] px-3 text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.04] dark:hover:bg-white/[0.10] disabled:opacity-50 cursor-pointer"
                    >
                      Buka Tautan
                    </button>
                  )}
                  {isUnread && (
                    <button
                      type="button"
                      disabled={busyId === item.id || markingAll}
                      onClick={() => handleMarkRead(item.id, null)}
                      className="min-h-[44px] sm:min-h-0 sm:h-8 inline-flex items-center gap-1 rounded-[9px] bg-[#1D1D1F] dark:bg-white/[0.14] px-3 text-xs font-semibold text-white hover:bg-black/80 disabled:opacity-50 cursor-pointer"
                    >
                      <Check size={14} aria-hidden="true" />
                      <span>Tandai Dibaca</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {!loading && !error && total > 20 && (
        <PaginationBar page={page} total={total} onPageChange={setPage} itemLabel="notifikasi" />
      )}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { ErrorState, LoadingState } from '../../components/feedback/StateViews.jsx';
import { api } from '../../lib/api/axios.js';
import { extractErrorMessage } from '../../lib/utils/format.js';
import { InspectorDashboardView } from './components/InspectorDashboardView.jsx';
import { ManagementDashboardView } from './components/ManagementDashboardView.jsx';
import { MarketingDashboardView } from './components/MarketingDashboardView.jsx';
import { SuperAdminDashboardView } from './components/SuperAdminDashboardView.jsx';

const jakartaDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' });

export function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [offlineCachedAt, setOfflineCachedAt] = useState(null);
  const [period, setPeriod] = useState('30D');

  const dashboardCacheKey = `urd_offline_dashboard_${user?.id || 'default'}`;

  // Inspector Field Dashboard Filters & Controls
  const [fieldSearch, setFieldSearch] = useState('');
  const [selectedTab, setFieldTab] = useState(null); // 'ALL' | 'TODAY' | 'PENDING' | 'UPCOMING' | 'COMPLETED'
  const [fieldViewMode, setFieldViewMode] = useState('CARDS'); // 'CARDS' | 'TABLE'
  const [displayMode, setDisplayMode] = useState('TABBED'); // 'TABBED' | 'STACKED'

  const activeSummary = useRef(null);
  const loadSummary = useCallback(async (isRefresh = false, customPeriod = period) => {
    // A period click and its effect can request the same summary in one render.
    const key = `${dashboardCacheKey}:${customPeriod}`;
    if (activeSummary.current?.key === key) return;
    const request = { key };
    activeSummary.current = request;
    const cacheKey = `${dashboardCacheKey}:${customPeriod}`;
    const readCachedDashboard = () => {
      try {
        const raw = localStorage.getItem(cacheKey);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    };

    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');
      const res = await api.get('/dashboard/summary', {
        params: customPeriod ? { period: customPeriod } : undefined,
        timeout: 8000
      });
      if (activeSummary.current !== request) return;
      setData(res.data);
      setOfflineCachedAt(null);
      try {
        localStorage.setItem(
          cacheKey,
          JSON.stringify({ data: res.data, cachedAt: Date.now() })
        );
      } catch {
        // ignore quota errors
      }
    } catch (err) {
      if (activeSummary.current !== request) return;
      const isNetworkFailure =
        !err?.response ||
        ['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT'].includes(err?.code) ||
        [502, 503, 504].includes(err?.response?.status) ||
        (typeof navigator !== 'undefined' && navigator.onLine === false);
      const cached = isNetworkFailure ? readCachedDashboard() : null;
      if (cached?.data) {
        setData(cached.data);
        setOfflineCachedAt(cached.cachedAt || Date.now());
        setError('');
      } else {
        setError(extractErrorMessage(err));
      }
    } finally {
      if (activeSummary.current === request) {
        activeSummary.current = null;
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [period, dashboardCacheKey]);

  // Sinkronisasi data awal dan otomatis di latar belakang secara realtime (tanpa perlu tombol refresh manual)
  useEffect(() => {
    loadSummary();

    const isInspectionActive = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        return params.has('inspectionId') || Boolean(sessionStorage.getItem('urd_active_inspection_id'));
      } catch {
        return false;
      }
    };

    // Polling periodik otomatis setiap 30 detik agar data tetap segar tanpa membebani server
    const interval = setInterval(() => {
      if (!isInspectionActive()) {
        loadSummary(true);
      }
    }, 30000);

    // Sinkronisasi instan saat pengguna kembali membuka tab atau aplikasi dari latar belakang
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !isInspectionActive()) {
        loadSummary(true);
      }
    };

    const handleFocus = () => {
      if (!isInspectionActive()) {
        loadSummary(true);
      }
    };

    const handleOnline = () => {
      if (!isInspectionActive()) {
        loadSummary(true);
      }
    };

    const handleRefresh = () => {
      if (!isInspectionActive()) {
        loadSummary(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('online', handleOnline);
    window.addEventListener('urd:refresh', handleRefresh);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('urd:refresh', handleRefresh);
    };
  }, [loadSummary]);

  const assignedUnits = useMemo(() => data?.assignedUnits || [], [data]);

  const todayStr = jakartaDay.format(new Date());
  // Klasifikasi unit lapangan ke dalam area operasional utama
  const categorizedUnits = useMemo(() => {
    const todayList = [];
    const pendingList = [];
    const upcomingList = [];
    const completedList = [];

    const scheduledDay = unit => unit.planned_date || (unit.start_at && jakartaDay.format(new Date(unit.start_at)));
    assignedUnits.forEach((u) => {
      if (['REVISI_INSPECTOR', 'DIKEMBALIKAN', 'PERLU_REVISI'].includes(u.lhpp_status)) {
        pendingList.push(u);
        return;
      }

      const isFinished =
        [
          'LHPP_FINAL',
          'LHPP_TERBIT',
          'LHPP_MENUNGGU_REVIEW_ADMIN',
          'LHPP_MENUNGGU_PENGESAHAN_AK3',
          'LHPP_DRAF',
          'LHPP_SIAP_PREVIEW',
          'FORM_TERKIRIM',
          'BAP_FINAL',
          'SIAP_DISTRIBUSI',
          'SEBAGIAN_DOKUMEN_DIKIRIM',
          'SELESAI'
        ].includes(u.unit_status) || u.inspection_status === 'TERKIRIM';

      if (isFinished) {
        completedList.push(u);
        return;
      }

      const scheduleDateStr = scheduledDay(u);

      const isInspectingNow = u.unit_status === 'SEDANG_DIPERIKSA';
      const isScheduledToday = scheduleDateStr === todayStr;

      if (isScheduledToday || isInspectingNow) {
        todayList.push(u);
        return;
      }

      const isFuture = scheduleDateStr && scheduleDateStr > todayStr;
      if (isFuture) {
        upcomingList.push(u);
        return;
      }

      pendingList.push(u);
    });

    return {
      today: todayList,
      pending: pendingList,
      upcoming: upcomingList.sort((a, b) => scheduledDay(a).localeCompare(scheduledDay(b))),
      completed: completedList
    };
  }, [assignedUnits, todayStr]);

  // Tampilkan pekerjaan yang masih perlu dilakukan saat jadwal hari ini kosong.
  const fieldTab = selectedTab || (categorizedUnits.today.length ? 'TODAY'
    : categorizedUnits.pending.length ? 'PENDING'
      : categorizedUnits.upcoming.length ? 'UPCOMING' : 'ALL');

  // Filter pencarian pada unit yang ditugaskan
  const matchesSearch = useCallback(
    (u) => {
      if (!fieldSearch.trim()) return true;
      const q = fieldSearch.toLowerCase().trim();
      return (
        (u.object_name && String(u.object_name).toLowerCase().includes(q)) ||
        (u.serial_number && String(u.serial_number).toLowerCase().includes(q)) ||
        (u.client_name && String(u.client_name).toLowerCase().includes(q)) ||
        (u.po_number && String(u.po_number).toLowerCase().includes(q)) ||
        (u.order_no && String(u.order_no).toLowerCase().includes(q)) ||
        (u.location_name && String(u.location_name).toLowerCase().includes(q)) ||
        (u.location_address && String(u.location_address).toLowerCase().includes(q)) ||
        (u.category_code && String(u.category_code).toLowerCase().includes(q))
      );
    },
    [fieldSearch]
  );

  const filteredUnitsForTab = useMemo(() => {
    const list = {
      TODAY: categorizedUnits.today,
      PENDING: categorizedUnits.pending,
      UPCOMING: categorizedUnits.upcoming,
      COMPLETED: categorizedUnits.completed
    }[fieldTab] || assignedUnits;

    return list.filter(matchesSearch);
  }, [fieldTab, categorizedUnits, assignedUnits, matchesSearch]);

  if (loading && !data) return <LoadingState message="Memuat dasbor..." />;
  if (error && !data) return <ErrorState message={error} onRetry={() => loadSummary()} />;
  if (!data) return null;

  const isInspector = ['INSPECTOR', 'AHLI_K3'].includes(user?.role);

  const staleErrorBanner = error ? (
    <div
      role="alert"
      className="mb-4 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs text-rose-900 dark:text-rose-100 flex flex-wrap items-center justify-between gap-2"
    >
      <span>Gagal memperbarui data terbaru: {error}. Menampilkan data tersimpan terakhir.</span>
      <button
        type="button"
        onClick={() => loadSummary(true)}
        className="rounded-lg border border-rose-300 dark:border-rose-700 bg-white dark:bg-rose-950 px-3 py-1.5 font-semibold text-rose-700 dark:text-rose-200 cursor-pointer"
      >
        Coba Lagi
      </button>
    </div>
  ) : null;

  const offlineBanner = offlineCachedAt ? (
    <div
      role="status"
      className="mb-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 text-xs text-amber-950 dark:text-amber-100 flex flex-wrap items-center justify-between gap-2"
    >
      <span>
        <strong>Mode Offline:</strong> Menampilkan data tersimpan (
        {new Date(offlineCachedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB).
        Draf dan foto akan tersinkronisasi saat koneksi kembali.
      </span>
    </div>
  ) : null;

  if (isInspector) {
    return (
      <>
        {staleErrorBanner}
        {offlineBanner}
        <InspectorDashboardView
          user={user}
          loadSummary={loadSummary}
          categorizedUnits={categorizedUnits}
          assignedUnits={assignedUnits}
          pendingAk3Approvals={data?.pendingAk3Approvals || []}
          fieldTab={fieldTab}
          setFieldTab={setFieldTab}
          displayMode={displayMode}
          setDisplayMode={setDisplayMode}
          fieldViewMode={fieldViewMode}
          setFieldViewMode={setFieldViewMode}
          fieldSearch={fieldSearch}
          setFieldSearch={setFieldSearch}
          filteredUnitsForTab={filteredUnitsForTab}
          matchesSearch={matchesSearch}
        />
      </>
    );
  }

  if (user?.role === 'MARKETING') {
    return (
      <>
        {staleErrorBanner}
        {offlineBanner}
        <MarketingDashboardView
        user={user}
        data={data}
        loadSummary={loadSummary}
        refreshing={refreshing}
        period={period}
        setPeriod={setPeriod}
        />
      </>
    );
  }

  if (user?.role === 'ADMIN_SISTEM') {
    return (
      <>
        {staleErrorBanner}
        {offlineBanner}
        <SuperAdminDashboardView
          user={user}
          data={data}
          loadSummary={loadSummary}
          refreshing={refreshing}
        />
      </>
    );
  }

  return (
    <>
      {staleErrorBanner}
      {offlineBanner}
      <ManagementDashboardView
        user={user}
        data={data}
        loadSummary={loadSummary}
        refreshing={refreshing}
        period={period}
        setPeriod={setPeriod}
      />
    </>
  );
}

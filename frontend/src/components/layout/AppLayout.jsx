import { useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { prefetchCoreRoutes } from '../../app/router.jsx';
import { APP_COPYRIGHT } from '../../lib/constants/appMeta.js';
import { AppVersionInfo } from '../ui/AppVersionInfo.jsx';
import { api } from '../../lib/api/axios.js';
import { getPendingSyncSummary, setupAutoSyncListener } from '../../lib/utils/offline-sync.js';
import { ErrorBoundary } from '../feedback/ErrorBoundary.jsx';
import { FeedbackProvider, useConfirm } from '../ui/FeedbackProvider.jsx';
import { GlobalSearchDialog } from '../search/GlobalSearchDialog.jsx';
import { getVisibleNav } from './navConfig.js';
import { BrandBlock, SidebarNav, SidebarLogout } from './SidebarNav.jsx';
import { TopHeader } from './TopHeader.jsx';
import { PushOptInBanner } from './PushOptInBanner.jsx';
import { MobileBottomNav } from './MobileBottomNav.jsx';

function LayoutShell() {
  const { user, logout } = useAuth();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!user?.id || !['INSPECTOR', 'AHLI_K3', 'ADMIN_SISTEM'].includes(user.role)) return undefined;
    return setupAutoSyncListener(api, user.id);
  }, [user?.id, user?.role]);

  // Collapsible sidebar state (tersimpan di localStorage)
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('urd_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const [searchOpen, setSearchOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pendingDots, setPendingDots] = useState({});
  const userMenuRef = useRef(null);

  const toggleSidebar = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('urd_sidebar_collapsed', String(next));
      } catch {
        // Preferensi sidebar hanya disimpan sebagai kenyamanan, bukan syarat fungsi.
      }
      return next;
    });
  };

  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  // Close profile dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (userMenuRef.current && e.target instanceof Node && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const visibleNav = useMemo(() => getVisibleNav(user?.role), [user?.role]);
  const currentNav = visibleNav.find((item) => location.pathname.startsWith(item.to));

  useEffect(() => {
    setUserMenuOpen(false);
  }, [location.pathname]);

  // Ambil jumlah notifikasi dan indikator pekerjaan tertunda secara berkala,
  // serta perbarui langsung ketika ada aksi/perubahan data atau perpindahan halaman.
  const checkStatusRef = useRef(null);

  useEffect(() => {
    let active = true;
    let debounceTimer = null;
    const controller = new AbortController();

    const checkNotifications = () => {
      if (document.visibilityState === 'hidden') return;
      api
        .get('/notifications?limit=30', { signal: controller.signal })
        .then(({ data }) => {
          if (active) setUnreadCount(data.unreadCount || 0);
        })
        .catch(() => {});

      Promise.allSettled([
        api.get('/dashboard/summary', { signal: controller.signal }),
        api.get('/dashboard/work-queue', { signal: controller.signal })
      ]).then(([summaryRes, queueRes]) => {
        if (!active) return;

        const summaryData = summaryRes.status === 'fulfilled' ? summaryRes.value?.data : null;
        const queueData = queueRes.status === 'fulfilled' ? queueRes.value?.data : null;
        if (!summaryData && !queueData) return;

        const m = summaryData?.metrics || {};
        const pipeline = m.documentPipeline || {};
        const queueTypes = new Set((queueData?.items || []).map((item) => item.type));

        const assignedPending = Array.isArray(summaryData?.assignedUnits)
          ? summaryData.assignedUnits.some((u) => !['FINAL', 'SELESAI'].includes(u.lhpp_status || u.status))
          : false;

        const newOrders = Number(m.newOrders || 0) > 0;
        const unassignedSchedules =
          Number(m.unassignedSchedules ?? pipeline.unassigned_schedules ?? 0) > 0;
        const skpAlert = Number(m.expiringSkpCount || 0) + Number(m.expiredSkpCount || 0) > 0;

        const lhppAdminReview =
          Number(m.lhppWaitingAdminReview ?? m.lhppWaitingReview ?? 0) > 0;
        const lhppRevision = Number(m.lhppReturned ?? m.returnedLhpp ?? m.revisionUnits ?? 0) > 0;
        const lhppAk3 = Number(m.lhppWaitingAk3 || 0) > 0;
        const lhppDist = Number(m.lhppWaitingDistribution || 0) > 0;

        const bapDraft = Number(m.bapDraft ?? m.draftBap ?? pipeline.bap_draft ?? 0) > 0;
        const distPending =
          Number(m.distPending ?? pipeline.dist_pending ?? 0) > 0 ||
          queueTypes.has('DOCUMENT_DISTRIBUTION');
        const suketUnregistered =
          Number(m.suketUnregistered ?? pipeline.suket_unregistered ?? 0) > 0 ||
          queueTypes.has('SUKET_RECORDING');
        const suketDraft = Number(m.suketDraft ?? pipeline.suket_draft ?? 0) > 0;
        const suketExpiring =
          Number(m.suketExpiring30d || 0) > 0 ||
          Number(m.pendingFollowups || 0) > 0 ||
          queueTypes.has('SUKET_EXPIRING');

        const openIssues = Number(m.openIssues || 0) > 0;
        const highIssues = Number(m.highPriorityIssues || 0) > 0;

        setPendingDots({
          '/app/dashboard': assignedPending,
          // PO & Order Masuk
          '/app/orders': newOrders,
          '/app/orders?status=ORDER_BARU': newOrders,
          // Jadwal & Penugasan K3
          '/app/schedule': unassignedSchedules || skpAlert,
          '/app/schedule?status=UNASSIGNED': unassignedSchedules,
          '/app/schedule?tab=skp': skpAlert,
          // Dokumen LHPP
          '/app/lhpp': lhppAdminReview || lhppRevision || lhppAk3 || lhppDist,
          '/app/lhpp?status=MENUNGGU_REVIEW_ADMIN': lhppAdminReview,
          '/app/lhpp?status=REVISI_INSPECTOR': lhppRevision,
          '/app/lhpp?status=MENUNGGU_PENGESAHAN_AK3': lhppAk3,
          '/app/lhpp?status=MENUNGGU_DISTRIBUSI_ADMIN': lhppDist,
          // Berita Acara (BAP)
          '/app/bap': bapDraft,
          '/app/bap?status=DRAF': bapDraft,
          // Distribusi & BAST
          '/app/distributions': distPending,
          '/app/distributions?status=SIAP_DIKIRIM': distPending,
          // Registri Suket Disnaker
          '/app/suket': suketUnregistered || suketDraft || suketExpiring,
          '/app/suket?view=register': suketUnregistered,
          '/app/suket?status=BERKAS_DISIAPKAN': suketDraft,
          '/app/suket?status=EXPIRING_SOON': suketExpiring,
          // Kendala Operasional
          '/app/issues': openIssues,
          '/app/issues?tab=ACTION_NEEDED': openIssues,
          '/app/issues?tab=HIGH_PRIORITY': highIssues,
          // Pengingat Suket Klien
          '/app/reminders': suketExpiring || skpAlert,
          '/app/reminders?tab=expiring': suketExpiring,
          '/app/reminders?tab=skp': skpAlert
        });
      });
    };

    checkStatusRef.current = checkNotifications;
    checkNotifications();
    let lastCheckedAt = Date.now();
    const interval = setInterval(() => {
      lastCheckedAt = Date.now();
      checkNotifications();
    }, 45000);

    const handleWorkUpdated = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (active) {
          lastCheckedAt = Date.now();
          checkNotifications();
        }
      }, 250);
    };

    const handleFocus = () => {
      if (Date.now() - lastCheckedAt >= 15000) {
        lastCheckedAt = Date.now();
        checkNotifications();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastCheckedAt >= 15000) {
        lastCheckedAt = Date.now();
        checkNotifications();
      }
    };

    window.addEventListener('focus', handleFocus);
    window.addEventListener('urd:work-updated', handleWorkUpdated);
    document.addEventListener('visibilitychange', handleVisibility);

    // Prefetch chunk halaman utama saat browser idle agar klik navigasi terasa instan
    let idleHandle = null;
    if (typeof window.requestIdleCallback === 'function') {
      idleHandle = window.requestIdleCallback(() => prefetchCoreRoutes(), { timeout: 2500 });
    } else {
      idleHandle = setTimeout(() => prefetchCoreRoutes(), 1500);
    }

    return () => {
      active = false;
      clearInterval(interval);
      if (debounceTimer) clearTimeout(debounceTimer);
      if (typeof window.cancelIdleCallback === 'function' && idleHandle !== null) {
        window.cancelIdleCallback(idleHandle);
      } else if (idleHandle !== null) {
        clearTimeout(idleHandle);
      }
      controller.abort();
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('urd:work-updated', handleWorkUpdated);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const handleLogout = async () => {
    setUserMenuOpen(false);
    const pending = await getPendingSyncSummary(user?.id).catch(() => ({ totalPending: 0 }));
    const ok = await confirm({
      title: 'Keluar dari Sistem?',
      message:
        pending.totalPending > 0
          ? `Masih ada ${pending.totalPending} data offline yang belum tersinkron. Keluar akan menghapus data offline di perangkat ini.`
          : 'Anda perlu masuk kembali untuk melanjutkan sesi. Data offline di perangkat ini akan dibersihkan.',
      confirmLabel: 'Ya, Keluar',
      tone: 'danger'
    });
    if (!ok) return;
    try {
      await logout();
    } finally {
      navigate('/login', { replace: true });
    }
  };

  const sidebarWidthClass = collapsed ? 'lg:w-[76px]' : 'lg:w-[252px]';
  const mainPaddingClass = collapsed ? 'lg:pl-[76px]' : 'lg:pl-[252px]';

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F5F5F7] dark:bg-[#0B0D11] text-[#1D1D1F] dark:text-[#F5F5F7] transition-colors">
      <a
        href="#main-content"
        className="fixed left-3 top-3 z-[70] -translate-y-20 rounded-lg bg-[#1D1D1F] px-4 py-3 text-sm font-semibold text-white shadow-lg focus:translate-y-0 focus:outline-none focus:ring-2 focus:ring-[#C81E1E] focus:ring-offset-2"
      >
        Lewati ke konten
      </a>
      {/* Sidebar Desktop Bergaya macOS Tahoe / System Settings */}
      <aside
        aria-label="Navigasi utama"
        className={`hidden lg:flex ${sidebarWidthClass} lg:flex-col lg:fixed lg:inset-y-0 urd-glass-sidebar text-[#1D1D1F] dark:text-[#F5F5F7] z-40 urd-sidebar-transition`}
      >
        <div className={`py-4 border-b border-black/[0.06] dark:border-white/[0.07] ${collapsed ? 'px-2.5 flex justify-center' : 'px-4'}`}>
          <BrandBlock compact={collapsed} />
        </div>

        <SidebarNav items={visibleNav} collapsed={collapsed} pendingDots={pendingDots} />

        <SidebarLogout collapsed={collapsed} onLogout={handleLogout} />
      </aside>

      {/* Konten Utama */}
      <div className={`flex-1 flex flex-col ${mainPaddingClass} min-w-0 urd-sidebar-transition`}>
        <TopHeader
          collapsed={collapsed}
          toggleSidebar={toggleSidebar}
          setSearchOpen={setSearchOpen}
          unreadCount={unreadCount}
          setUnreadCount={setUnreadCount}
          userMenuOpen={userMenuOpen}
          setUserMenuOpen={setUserMenuOpen}
          userMenuRef={userMenuRef}
          user={user}
          handleLogout={handleLogout}
          currentNav={currentNav}
        />

        {/* Konten Halaman Utama */}
        <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 overflow-x-clip p-3.5 sm:p-6 lg:p-7 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-8 max-w-[92rem] w-full mx-auto focus:outline-none">
          <PushOptInBanner />
          <ErrorBoundary resetKey={location.pathname}>
            <div key={location.pathname} className="urd-page-enter">
              <Outlet />
            </div>
          </ErrorBoundary>
        </main>

        {/* Footer Aplikasi Bergaya Enterprise */}
        <footer className="hidden lg:flex border-t border-black/[0.06] dark:border-white/[0.07] bg-white/60 dark:bg-[#151821]/60 px-6 py-3 text-[11px] text-[#6E6E73] dark:text-[#98989D] items-center justify-between gap-2 transition-colors">
          <span>{APP_COPYRIGHT}</span>
          <AppVersionInfo className="text-[11px] text-[#86868B] dark:text-[#8E8E93]" />
        </footer>

        <GlobalSearchDialog isOpen={searchOpen} onClose={() => setSearchOpen(false)} />

        {/* Bar Navigasi Bawah Mobile */}
        <MobileBottomNav
          onOpenSearch={() => setSearchOpen(true)}
          onLogout={handleLogout}
        />
      </div>
    </div>
  );
}

export function AppLayout() {
  return (
    <FeedbackProvider>
      <LayoutShell />
    </FeedbackProvider>
  );
}

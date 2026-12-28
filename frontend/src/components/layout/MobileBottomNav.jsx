import { useCallback, useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import { prefetchRoute } from '../../app/router.jsx';
import { SquaresFour } from '@phosphor-icons/react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { getMobileNavConfig, attachSubmenus } from './navConfig.js';
import { MobileNavDrawer } from './MobileNavDrawer.jsx';

export function MobileBottomNav({ onOpenSearch, onLogout }) {
  const { user } = useAuth();
  const location = useLocation();
  const role = user?.role;

  const [moreDrawerOpen, setMoreDrawerOpen] = useState(false);

  const handleCloseDrawer = useCallback(() => {
    setMoreDrawerOpen(false);
  }, []);

  const handleToggleDrawer = useCallback(() => {
    setMoreDrawerOpen((prev) => !prev);
  }, []);

  // Item drawer memakai submenu yang sama dengan sidebar agar sub-halaman
  // tidak lagi ditampilkan sebagai deretan tab di dalam halaman.
  const { primary, moreGroups } = useMemo(() => {
    const config = getMobileNavConfig(role);
    return {
      primary: config.primary,
      moreGroups: config.moreGroups.map((group) => ({
        ...group,
        items: group.items.map((item) => attachSubmenus(item, role))
      }))
    };
  }, [role]);

  // Sembunyikan navigasi bawah ketika lembar inspeksi lapangan sedang aktif agar tidak menghalangi form atau disentuh tidak sengaja
  const isInspectionOpen = useMemo(() => {
    return (
      ['/app/dashboard', '/app/inspections'].includes(location.pathname) &&
      new URLSearchParams(location.search).has('inspectionId')
    );
  }, [location.pathname, location.search]);

  // Periksa apakah rute saat ini berada dalam salah satu item menu di dalam drawer "Lainnya"
  const isMoreActive = useMemo(() => {
    return moreGroups.some((group) =>
      group.items.some((item) => location.pathname.startsWith(item.to.split('?')[0]))
    );
  }, [moreGroups, location.pathname]);

  if (isInspectionOpen) {
    return null;
  }

  return (
    <>
      <nav
        aria-label="Navigasi bawah mobile"
        className="lg:hidden fixed bottom-[calc(0.65rem+env(safe-area-inset-bottom))] inset-x-2.5 sm:inset-x-3.5 max-w-md mx-auto z-40 rounded-[26px] urd-glass-bottom-bar px-2 py-1 transition-all"
      >
        <div className="grid grid-cols-5 items-center">
          {primary.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/app/dashboard'}
                onPointerEnter={() => prefetchRoute(item.to)}
                onTouchStart={() => prefetchRoute(item.to)}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center py-1 px-0.5 sm:px-1 rounded-2xl transition-all min-h-[48px] select-none cursor-pointer ${
                    isActive
                      ? 'text-[#C81E1E] dark:text-rose-400 font-semibold'
                      : 'text-slate-600 dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] font-medium'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <div
                      className={`relative flex items-center justify-center w-10 h-7 rounded-full transition-all duration-200 ${
                        isActive
                          ? 'bg-rose-500/12 dark:bg-rose-500/20'
                          : 'bg-transparent'
                      }`}
                    >
                      <Icon
                        size={20}
                        weight={isActive ? 'fill' : 'regular'}
                        aria-hidden="true"
                      />
                    </div>
                    <span className="text-[10.5px] sm:text-[11px] leading-tight tracking-[-0.01em] mt-0.5 truncate max-w-full">
                      {item.label}
                    </span>
                  </>
                )}
              </NavLink>
            );
          })}

          {/* Tombol ke-5: Menu Lainnya (Memicu Sheet Drawer) */}
          <button
            type="button"
            onClick={handleToggleDrawer}
            aria-label="Tampilkan menu lainnya"
            aria-expanded={moreDrawerOpen}
            className={`flex flex-col items-center justify-center w-full py-1 px-0.5 sm:px-1 rounded-2xl transition-all min-h-[48px] select-none cursor-pointer ${
              isMoreActive || moreDrawerOpen
                ? 'text-[#C81E1E] dark:text-rose-400 font-semibold'
                : 'text-slate-600 dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] font-medium'
            }`}
          >
            <div
              className={`relative flex items-center justify-center w-10 h-7 rounded-full transition-all duration-200 ${
                isMoreActive || moreDrawerOpen
                  ? 'bg-rose-500/12 dark:bg-rose-500/20'
                  : 'bg-transparent'
              }`}
            >
              <SquaresFour
                size={20}
                weight={isMoreActive || moreDrawerOpen ? 'fill' : 'regular'}
                aria-hidden="true"
              />
            </div>
            <span className="text-[10.5px] sm:text-[11px] leading-tight tracking-[-0.01em] mt-0.5 truncate max-w-full">
              Lainnya
            </span>
          </button>
        </div>
      </nav>

      {/* Drawer Bottom Sheet Menu Tambahan */}
      <MobileNavDrawer
        open={moreDrawerOpen}
        onClose={handleCloseDrawer}
        user={user}
        moreGroups={moreGroups}
        onLogout={onLogout}
        onOpenSearch={onOpenSearch}
      />
    </>
  );
}

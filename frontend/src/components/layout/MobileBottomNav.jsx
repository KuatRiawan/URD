import { useCallback, useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import { prefetchRoute } from '../../app/router.jsx';
import { SquaresFour } from '@phosphor-icons/react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { getMobileNavConfig, attachSubmenus } from './navConfig.js';
import { MobileNavDrawer } from './MobileNavDrawer.jsx';

export function getSubmenuPendingCount(sub, pendingDots = {}) {
  if (!sub || sub.header) return 0;
  let sum = Number(pendingDots[sub.to] || 0);
  if (Array.isArray(sub.submenus) && sub.submenus.length > 0) {
    for (const nested of sub.submenus) {
      sum += getSubmenuPendingCount(nested, pendingDots);
    }
  }
  return sum;
}

export function getItemPendingCount(item, pendingDots = {}) {
  if (!item) return 0;
  const direct = Number(pendingDots[item.to] || 0);

  if (Array.isArray(item.submenus) && item.submenus.length > 0) {
    let sum = 0;
    let countedDirect = false;
    for (const sub of item.submenus) {
      if (sub.header) continue;
      if (sub.to === item.to) countedDirect = true;
      sum += getSubmenuPendingCount(sub, pendingDots);
    }
    return sum + (countedDirect ? 0 : direct);
  }

  if (direct > 0) return direct;

  if (!String(item.to || '').includes('?')) {
    let sum = 0;
    const basePath = item.to.split('?')[0];
    for (const [key, val] of Object.entries(pendingDots)) {
      if (key.split('?')[0] === basePath && Number(val) > 0) {
        sum += Number(val);
      }
    }
    return sum;
  }

  return 0;
}

function MobileTabBadge({ count }) {
  if (!count || count <= 0) return null;
  const text = count > 99 ? '99+' : String(count);
  return (
    <span
      aria-label={`${count} menunggu`}
      className="absolute -top-1 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#C81E1E] text-white text-[9px] font-bold leading-none inline-flex items-center justify-center tabular-nums ring-2 ring-white dark:ring-[#151821]"
    >
      {text}
    </span>
  );
}

export function MobileBottomNav({ onOpenSearch, onLogout, pendingDots = {} }) {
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

  const moreBadgeCount = useMemo(() => {
    let total = 0;
    for (const group of moreGroups) {
      for (const item of group.items) {
        total += getItemPendingCount(item, pendingDots);
      }
    }
    return total;
  }, [moreGroups, pendingDots]);

  const isInspectionOpen = useMemo(() => {
    return (
      ['/app/dashboard', '/app/inspections'].includes(location.pathname) &&
      new URLSearchParams(location.search).has('inspectionId')
    );
  }, [location.pathname, location.search]);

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
        className="lg:hidden fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] inset-x-2.5 sm:inset-x-3.5 max-w-md mx-auto z-40 rounded-[26px] urd-glass-bottom-bar px-1.5 py-1 transition-all"
      >
        <div className="grid grid-cols-5 items-center">
          {primary.map((item) => {
            const Icon = item.icon;
            const badgeCount = getItemPendingCount(item, pendingDots);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/app/dashboard'}
                onPointerEnter={() => prefetchRoute(item.to)}
                onTouchStart={() => prefetchRoute(item.to)}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center py-1 px-0.5 sm:px-1 rounded-2xl transition-all min-h-[52px] select-none cursor-pointer ${
                    isActive
                      ? 'text-[#C81E1E] dark:text-rose-400 font-semibold'
                      : 'text-slate-600 dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] font-medium'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <div
                      className={`relative flex items-center justify-center w-11 h-7 rounded-full transition-all duration-200 ${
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
                      <MobileTabBadge count={badgeCount} />
                    </div>
                    <span className="text-[10.5px] sm:text-[11px] leading-tight tracking-[-0.01em] mt-0.5 truncate max-w-full">
                      {item.label}
                    </span>
                  </>
                )}
              </NavLink>
            );
          })}

          <button
            type="button"
            onClick={handleToggleDrawer}
            aria-label="Tampilkan menu lainnya"
            aria-expanded={moreDrawerOpen}
            className={`flex flex-col items-center justify-center w-full py-1 px-0.5 sm:px-1 rounded-2xl transition-all min-h-[52px] select-none cursor-pointer ${
              isMoreActive || moreDrawerOpen
                ? 'text-[#C81E1E] dark:text-rose-400 font-semibold'
                : 'text-slate-600 dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] font-medium'
            }`}
          >
            <div
              className={`relative flex items-center justify-center w-11 h-7 rounded-full transition-all duration-200 ${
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
              <MobileTabBadge count={moreBadgeCount} />
            </div>
            <span className="text-[10.5px] sm:text-[11px] leading-tight tracking-[-0.01em] mt-0.5 truncate max-w-full">
              Lainnya
            </span>
          </button>
        </div>
      </nav>

      <MobileNavDrawer
        open={moreDrawerOpen}
        onClose={handleCloseDrawer}
        user={user}
        moreGroups={moreGroups}
        onLogout={onLogout}
        onOpenSearch={onOpenSearch}
        pendingDots={pendingDots}
      />
    </>
  );
}

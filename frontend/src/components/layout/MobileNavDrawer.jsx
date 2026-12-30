import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import {
  CaretDown,
  MagnifyingGlass,
  SignOut,
  X
} from '@phosphor-icons/react';
import { ROLE_LABELS } from '../../lib/utils/format.js';
import { ThemeToggle } from '../ui/ThemeToggle.jsx';
import { useDialogFocus } from '../ui/useDialogFocus.js';
import { getInitials } from './SidebarNav.jsx';
import { resolveActiveSubmenu } from './navConfig.js';
import { getItemPendingCount, getSubmenuPendingCount } from './MobileBottomNav.jsx';

function DrawerPendingBadge({ count, active = false }) {
  const num = Number(count || 0);
  if (num <= 0) return null;
  const text = num > 99 ? '99+' : String(num);
  return (
    <span
      aria-label={`${num} perlu ditindaklanjuti`}
      className={`min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold leading-none inline-flex items-center justify-center tabular-nums shrink-0 ${
        active
          ? 'bg-white text-[#C81E1E]'
          : 'bg-[#C81E1E] text-white'
      }`}
    >
      {text}
    </span>
  );
}

export function MobileNavDrawer({
  open,
  onClose,
  user,
  moreGroups = [],
  onLogout,
  onOpenSearch,
  pendingDots = {}
}) {
  const location = useLocation();
  const drawerRef = useRef(null);
  const listRef = useRef(null);
  const dragStartYRef = useRef(null);
  const lastPathnameRef = useRef(location.pathname);
  const [dragOffset, setDragOffset] = useState(0);
  const [mobileExpandedKeys, setMobileExpandedKeys] = useState(() => ({
    '/app/orders': true
  }));
  useDialogFocus(open, drawerRef, onClose);

  const handleTouchStart = (e) => {
    dragStartYRef.current = e.touches?.[0]?.clientY ?? null;
  };
  const handleTouchMove = (e) => {
    if (dragStartYRef.current === null) return;
    const currentY = e.touches?.[0]?.clientY;
    if (typeof currentY !== 'number') return;
    const delta = currentY - dragStartYRef.current;
    setDragOffset(delta > 0 ? Math.min(220, delta) : 0);
  };
  const handleTouchEnd = () => {
    if (dragStartYRef.current === null) return;
    dragStartYRef.current = null;
    if (dragOffset > 70) {
      setDragOffset(0);
      onClose?.();
    } else {
      setDragOffset(0);
    }
  };

  // Kunci scroll latar belakang saat drawer terbuka.
  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Buka otomatis grup submenu yang memuat halaman aktif maupun item yang memiliki badge tindakan.
  useEffect(() => {
    if (!open) return;
    const currentLocation = { pathname: location.pathname, search: location.search };
    const next = {};
    for (const group of moreGroups) {
      for (const item of group.items) {
        if (!item.submenus?.length) continue;
        const isCurrent = currentLocation.pathname.startsWith(item.to);
        const hasPending = getItemPendingCount(item, pendingDots) > 0;
        if (isCurrent || hasPending) {
          next[item.to] = true;
          const activeSubTo = isCurrent ? resolveActiveSubmenu(item.submenus, currentLocation) : null;
          item.submenus.forEach((sub) => {
            if (sub.submenus?.length && (activeSubTo === sub.to || getSubmenuPendingCount(sub, pendingDots) > 0)) {
              next[sub.to] = true;
            }
          });
        }
      }
    }
    setMobileExpandedKeys(next);
  }, [open, location.pathname, location.search, moreGroups, pendingDots]);

  // Daftar submenu bisa panjang: gulirkan drawer ke submenu yang sedang aktif.
  useEffect(() => {
    if (!open) return;
    const container = listRef.current;
    const activeItems = container?.querySelectorAll('[data-submenu-active="true"]');
    activeItems?.[activeItems.length - 1]?.scrollIntoView?.({ block: 'nearest' });
  }, [open, location.pathname, location.search, mobileExpandedKeys]);

  // Tutup drawer secara otomatis hanya jika rute berpindah saat drawer sedang terbuka
  useEffect(() => {
    if (open && lastPathnameRef.current !== location.pathname) {
      onClose();
    }
    lastPathnameRef.current = location.pathname;
  }, [location.pathname, open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Menu Lengkap Layanan PT Upaya Riksa Daya"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/40 dark:bg-black/55 backdrop-blur-[1.5px] transition-opacity duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Sheet Panel */}
      <div
        ref={drawerRef}
        style={dragOffset > 0 ? { transform: `translateY(${dragOffset}px)`, transition: 'none' } : undefined}
        className="relative z-10 w-full max-h-[88dvh] flex flex-col rounded-t-[24px] bg-[#F5F5F7] dark:bg-[#151821] border-t border-black/[0.08] dark:border-white/[0.08] shadow-pop overflow-hidden animate-sheet-up pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        {/* Handle Bar */}
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          className="flex justify-center pt-2.5 pb-1 shrink-0 touch-pan-y"
          aria-hidden="true"
        >
          <span className="w-10 h-1 rounded-full bg-black/20 dark:bg-white/25" />
        </div>

        {/* Drawer Header: Profil Pengguna & Aksi Cepat */}
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          className="flex items-center justify-between px-5 py-3 border-b border-black/[0.06] dark:border-white/[0.07] shrink-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-full bg-[#C81E1E] text-xs font-bold text-white shadow-2xs overflow-hidden">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.fullName} className="h-full w-full object-cover" />
              ) : (
                getInitials(user?.fullName)
              )}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
                {user?.fullName || 'Pengguna'}
              </p>
              <p className="truncate text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D] mt-0.5">
                {ROLE_LABELS[user?.role] || user?.role}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {typeof onOpenSearch === 'function' && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSearch();
                }}
                aria-label="Pencarian Cepat Data"
                className="h-11 w-11 inline-flex items-center justify-center rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1E222D] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.04] dark:hover:bg-white/[0.08] cursor-pointer"
              >
                <MagnifyingGlass size={16} />
              </button>
            )}

            <ThemeToggle />

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup menu"
              className="h-11 w-11 inline-flex items-center justify-center rounded-xl bg-black/[0.05] dark:bg-white/[0.08] text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white cursor-pointer"
            >
              <X size={17} weight="bold" />
            </button>
          </div>
        </div>

        {/* Daftar Menu Tambahan per Kategori (iOS Grouped Inset List) */}
        <div ref={listRef} className="p-4 sm:p-5 overflow-y-auto space-y-5">
          {moreGroups.map((group, groupIdx) => (
            <div key={group.title || groupIdx}>
              <h3 className="text-[11px] font-semibold tracking-[-0.005em] text-[#6E6E73] dark:text-[#98989D] mb-2 px-1.5">
                {group.title}
              </h3>

              <div className="rounded-2xl bg-white dark:bg-[#1E222D] border border-black/[0.06] dark:border-white/[0.07] divide-y divide-black/[0.05] dark:divide-white/[0.06] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const hasSubmenus = Array.isArray(item.submenus) && item.submenus.length > 0;
                  const isActive = location.pathname.startsWith(item.to);

                  if (hasSubmenus) {
                    const isExpanded = Boolean(mobileExpandedKeys[item.to]);
                    const activeSubmenuTo = resolveActiveSubmenu(item.submenus, location);
                    const itemPendingCount = getItemPendingCount(item, pendingDots);
                    return (
                      <div key={item.to} className="flex flex-col">
                        <button
                          type="button"
                          onClick={() =>
                            setMobileExpandedKeys((prev) => ({
                              ...prev,
                              [item.to]: !prev[item.to]
                            }))
                          }
                          aria-expanded={isExpanded}
                          className={`flex items-center justify-between px-3.5 py-2.5 transition-all select-none min-h-[46px] cursor-pointer ${
                            isActive
                              ? 'bg-rose-50/70 dark:bg-rose-950/35 text-[#C81E1E] dark:text-rose-400 font-semibold'
                              : 'text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] font-medium'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`h-8 w-8 rounded-[9px] flex items-center justify-center shrink-0 ${
                                isActive
                                  ? 'bg-[#C81E1E] text-white shadow-2xs'
                                  : 'bg-[#F5F5F7] dark:bg-white/[0.06] text-[#6E6E73] dark:text-[#98989D]'
                              }`}
                            >
                              <Icon size={17} weight={isActive ? 'fill' : 'regular'} aria-hidden="true" />
                            </div>
                            <span className="text-[13px] whitespace-normal break-words text-left leading-snug">{item.label}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <DrawerPendingBadge count={itemPendingCount} />
                            <CaretDown
                              size={15}
                              weight="bold"
                              className={`shrink-0 text-[#86868B] transition-transform duration-200 ${
                                isExpanded ? 'rotate-180' : 'rotate-0'
                              }`}
                            />
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="bg-black/[0.02] dark:bg-white/[0.02] border-t border-black/[0.04] dark:border-white/[0.04] pl-11 pr-3 py-1 space-y-0.5 animate-submenu-in">
                            {item.submenus.map((sub, subIdx) => {
                              if (sub.header) {
                                return (
                                  <p
                                    key={`submenu-header-${subIdx}`}
                                    className="mt-1.5 px-2.5 pt-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#86868B] dark:text-[#8E8E93] border-t border-black/[0.06] dark:border-white/[0.07]"
                                  >
                                    {sub.header}
                                  </p>
                                );
                              }

                              const isSubActive = activeSubmenuTo === sub.to;
                              const hasNestedSubmenus = Array.isArray(sub.submenus) && sub.submenus.length > 0;

                              if (hasNestedSubmenus) {
                                const isNestedExpanded = Boolean(mobileExpandedKeys[sub.to]);
                                const activeNestedTo = resolveActiveSubmenu(sub.submenus, location);
                                const hasActiveNestedChild = Boolean(activeNestedTo);
                                const subPendingCount = getSubmenuPendingCount(sub, pendingDots);

                                return (
                                  <div key={sub.to} className="space-y-0.5">
                                    <div
                                      className={`flex items-center justify-between rounded-[8px] transition-all ${
                                        isSubActive && !hasActiveNestedChild
                                          ? 'bg-[#C81E1E] text-white font-semibold shadow-xs'
                                          : isSubActive && hasActiveNestedChild
                                          ? 'bg-[#C81E1E]/12 dark:bg-rose-500/20 text-[#C81E1E] dark:text-rose-300 font-semibold'
                                          : 'text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white font-medium'
                                      }`}
                                    >
                                      <Link
                                        to={sub.to}
                                        onClick={onClose}
                                        data-submenu-active={isSubActive ? 'true' : undefined}
                                        aria-current={isSubActive && !activeNestedTo ? 'page' : undefined}
                                        className="flex-1 min-w-0 min-h-11 flex items-center justify-between gap-2 py-2 px-2.5 text-[12px] whitespace-normal break-words text-left leading-snug cursor-pointer"
                                      >
                                        <span>{sub.label}</span>
                                        <DrawerPendingBadge count={subPendingCount} active={isSubActive && !hasActiveNestedChild} />
                                      </Link>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setMobileExpandedKeys((prev) => ({
                                            ...prev,
                                            [sub.to]: !prev[sub.to]
                                          }))
                                        }
                                        aria-expanded={isNestedExpanded}
                                        aria-label={`Tampilkan sub-bab ${sub.label}`}
                                        className={`shrink-0 mr-1 p-1.5 rounded-[6px] cursor-pointer ${
                                          isSubActive && !hasActiveNestedChild
                                            ? 'text-white/90 hover:bg-white/15'
                                            : isSubActive && hasActiveNestedChild
                                            ? 'text-[#C81E1E] dark:text-rose-300 hover:bg-[#C81E1E]/10'
                                            : 'text-[#86868B] hover:text-[#1D1D1F] dark:hover:text-white'
                                        }`}
                                      >
                                        <CaretDown
                                          size={13}
                                          weight="bold"
                                          className={`transition-transform duration-200 ${
                                            isNestedExpanded ? 'rotate-180' : 'rotate-0'
                                          }`}
                                        />
                                      </button>
                                    </div>

                                    {isNestedExpanded && (
                                      <div className="ml-3 pl-2.5 border-l border-black/[0.08] dark:border-white/[0.10] space-y-0.5 py-0.5 animate-submenu-in">
                                        {sub.submenus.map((nested) => {
                                          const isNestedActive = activeNestedTo === nested.to;
                                          const nestedPendingCount = Number(pendingDots[nested.to] || 0);
                                          return (
                                            <Link
                                              key={nested.to}
                                              to={nested.to}
                                              onClick={onClose}
                                              data-submenu-active={isNestedActive ? 'true' : undefined}
                                              aria-current={isNestedActive ? 'page' : undefined}
                                              className={`flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-[7px] text-[11.5px] transition-all cursor-pointer ${
                                                isNestedActive
                                                  ? 'bg-[#C81E1E] text-white font-semibold shadow-xs'
                                                  : 'text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white font-medium'
                                              }`}
                                            >
                                              <span className="whitespace-normal break-words text-left leading-snug">{nested.label}</span>
                                              {nestedPendingCount > 0 ? (
                                                <DrawerPendingBadge count={nestedPendingCount} active={isNestedActive} />
                                              ) : isNestedActive ? (
                                                <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0 ml-1.5" />
                                              ) : null}
                                            </Link>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                );
                              }

                              const subPendingCount = Number(pendingDots[sub.to] || 0);
                              return (
                                <Link
                                  key={sub.to}
                                  to={sub.to}
                                  onClick={onClose}
                                  data-submenu-active={isSubActive ? 'true' : undefined}
                                  aria-current={isSubActive ? 'page' : undefined}
                                  className={`flex items-center justify-between gap-2 py-2 px-2.5 rounded-[8px] text-[12px] transition-all cursor-pointer ${
                                    isSubActive
                                      ? 'bg-[#C81E1E] text-white font-semibold shadow-xs'
                                      : 'text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white font-medium'
                                  }`}
                                >
                                  <span>{sub.label}</span>
                                  {subPendingCount > 0 ? (
                                    <DrawerPendingBadge count={subPendingCount} active={isSubActive} />
                                  ) : isSubActive ? (
                                    <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0 ml-1.5" />
                                  ) : null}
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }

                  const directPendingCount = getItemPendingCount(item, pendingDots);
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={onClose}
                      className={`flex items-center gap-3 px-3.5 py-2.5 transition-all select-none min-h-[46px] cursor-pointer ${
                        isActive
                          ? 'bg-rose-50/70 dark:bg-rose-950/35 text-[#C81E1E] dark:text-rose-400 font-semibold'
                          : 'text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] font-medium'
                      }`}
                    >
                      <div
                        className={`h-8 w-8 rounded-[9px] flex items-center justify-center shrink-0 ${
                          isActive
                            ? 'bg-[#C81E1E] text-white shadow-2xs'
                            : 'bg-[#F5F5F7] dark:bg-white/[0.06] text-[#6E6E73] dark:text-[#98989D]'
                        }`}
                      >
                        <Icon size={17} weight={isActive ? 'fill' : 'regular'} aria-hidden="true" />
                      </div>
                      <span className="text-[13px] whitespace-normal break-words text-left leading-snug flex-1">{item.label}</span>
                      {directPendingCount > 0 ? (
                        <DrawerPendingBadge count={directPendingCount} />
                      ) : isActive ? (
                        <span className="h-1.5 w-1.5 rounded-full bg-[#C81E1E] dark:bg-rose-400 mr-1" />
                      ) : null}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Footer Drawer: Tombol Keluar Sesi */}
        <div className="p-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] border-t border-black/[0.06] dark:border-white/[0.07] bg-white/80 dark:bg-[#151821]/80 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              if (onLogout) onLogout();
            }}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1E222D] text-xs font-semibold text-[#C81E1E] dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors shadow-[0_1px_2px_rgba(0,0,0,0.03)] cursor-pointer"
          >
            <SignOut size={16} weight="bold" aria-hidden="true" />
            <span>Keluar</span>
          </button>
        </div>
      </div>
    </div>
  );
}


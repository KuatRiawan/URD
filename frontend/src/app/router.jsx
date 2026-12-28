import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router';
import { useAuth } from './providers/AuthProvider.jsx';
import { AppLayout } from '../components/layout/AppLayout.jsx';
import { LoadingState } from '../components/feedback/StateViews.jsx';

import { LoginPage } from '../features/auth/LoginPage.jsx';

const ROUTE_LOADERS = {
  '/verifikasi': () => import('../features/public/VerificationPage.jsx'),
  '/portal': () => import('../features/public/ClientPortalPage.jsx'),
  '/privacy': () => import('../features/public/PrivacyNoticePage.jsx'),
  '/forbidden': () => import('../features/auth/ForbiddenPage.jsx'),
  '/app/dashboard': () => import('../features/dashboard/DashboardPage.jsx'),
  '/app/clients': () => import('../features/clients/ClientsPage.jsx'),
  '/app/objects': () => import('../features/objects/ObjectsPage.jsx'),
  '/app/orders': () => import('../features/orders/OrdersPage.jsx'),
  '/app/schedule': () => import('../features/scheduling/SchedulePage.jsx'),
  '/app/inspections': () => import('../features/inspections/InspectionsPage.jsx'),
  '/app/bap': () => import('../features/bap/BapPage.jsx'),
  '/app/lhpp': () => import('../features/lhpp/LhppPage.jsx'),
  '/app/history': () => import('../features/history/HistoryPage.jsx'),
  '/app/suket': () => import('../features/suket/SuketPage.jsx'),
  '/app/reminders': () => import('../features/reminders/RemindersPage.jsx'),
  '/app/users': () => import('../features/users/UsersPage.jsx'),
  '/app/notifications': () => import('../features/notifications/NotificationsPage.jsx'),
  '/app/audit-logs': () => import('../features/audit-log/AuditLogPage.jsx'),
  '/app/settings': () => import('../features/settings/SettingsPage.jsx'),
  '/app/distributions': () => import('../features/distributions/DocumentDistributionPage.jsx'),
  '/app/issues': () => import('../features/issues/IssuesPage.jsx')
};

const prefetchedRoutes = new Set();

export function prefetchRoute(to) {
  if (!to || typeof window === 'undefined') return;
  const basePath = String(to).split('?')[0];
  if (prefetchedRoutes.has(basePath)) return;
  const loader = ROUTE_LOADERS[basePath];
  if (!loader) return;
  prefetchedRoutes.add(basePath);
  loader().catch(() => {
    prefetchedRoutes.delete(basePath);
  });
}

export function prefetchCoreRoutes() {
  const corePaths = [
    '/app/dashboard',
    '/app/orders',
    '/app/schedule',
    '/app/inspections',
    '/app/bap',
    '/app/lhpp',
    '/app/suket'
  ];
  corePaths.forEach((p) => prefetchRoute(p));
}

const loadPage = (importPage, exportName) =>
  lazy(() => importPage().then((module) => ({ default: module[exportName] })));

const VerificationPage = loadPage(ROUTE_LOADERS['/verifikasi'], 'VerificationPage');
const ClientPortalPage = loadPage(ROUTE_LOADERS['/portal'], 'ClientPortalPage');
const PrivacyNoticePage = loadPage(ROUTE_LOADERS['/privacy'], 'PrivacyNoticePage');
const ForbiddenPage = loadPage(ROUTE_LOADERS['/forbidden'], 'ForbiddenPage');
const DashboardPage = loadPage(ROUTE_LOADERS['/app/dashboard'], 'DashboardPage');
const ClientsPage = loadPage(ROUTE_LOADERS['/app/clients'], 'ClientsPage');
const ObjectsPage = loadPage(ROUTE_LOADERS['/app/objects'], 'ObjectsPage');
const OrdersPage = loadPage(ROUTE_LOADERS['/app/orders'], 'OrdersPage');
const SchedulePage = loadPage(ROUTE_LOADERS['/app/schedule'], 'SchedulePage');
const InspectionsPage = loadPage(ROUTE_LOADERS['/app/inspections'], 'InspectionsPage');
const BapPage = loadPage(ROUTE_LOADERS['/app/bap'], 'BapPage');
const LhppPage = loadPage(ROUTE_LOADERS['/app/lhpp'], 'LhppPage');
const HistoryPage = loadPage(ROUTE_LOADERS['/app/history'], 'HistoryPage');
const SuketPage = loadPage(ROUTE_LOADERS['/app/suket'], 'SuketPage');
const RemindersPage = loadPage(ROUTE_LOADERS['/app/reminders'], 'RemindersPage');
const UsersPage = loadPage(ROUTE_LOADERS['/app/users'], 'UsersPage');
const NotificationsPage = loadPage(ROUTE_LOADERS['/app/notifications'], 'NotificationsPage');
const AuditLogPage = loadPage(ROUTE_LOADERS['/app/audit-logs'], 'AuditLogPage');
const SettingsPage = loadPage(ROUTE_LOADERS['/app/settings'], 'SettingsPage');
const DocumentDistributionPage = loadPage(ROUTE_LOADERS['/app/distributions'], 'DocumentDistributionPage');
const IssuesPage = loadPage(ROUTE_LOADERS['/app/issues'], 'IssuesPage');

const ROLE_ALIASES = {
  AHLI_K3: 'INSPECTOR',
  INSPECTOR: 'AHLI_K3',
  MANAGER: 'PIMPINAN',
  PIMPINAN: 'MANAGER'
};

export function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F5F7] dark:bg-[#0B0D11] p-6">
        <LoadingState message="Memeriksa sesi keamanan PT Upaya Riksa Daya..." />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to="/app/dashboard" replace />;
}

export function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F5F7] dark:bg-[#0B0D11] p-6">
        <LoadingState message="Memverifikasi hak akses pengguna..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}

export function RequireRole({ allowedRoles, children }) {
  const { user } = useAuth();
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (allowedRoles) {
    const userRole = user.role;
    const aliasRole = ROLE_ALIASES[userRole];
    const hasRole = allowedRoles.includes(userRole) || (aliasRole && allowedRoles.includes(aliasRole));
    if (!hasRole) {
      return <ForbiddenPage />;
    }
  }
  return children;
}

function InspectionsRedirect() {
  const location = useLocation();
  return <Navigate to={`/app/dashboard${location.search || ''}`} replace />;
}

export function AppRoutes() {
  return (
    <Suspense fallback={<LoadingState message="Memuat halaman PT Upaya Riksa Daya..." />}>
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/privacy" element={<PrivacyNoticePage />} />
      <Route path="/verifikasi/:code" element={<VerificationPage />} />
      <Route path="/verify/:code" element={<VerificationPage />} />
      <Route path="/portal/:token" element={<ClientPortalPage />} />

      <Route
        path="/app"
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="/app/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route
          path="clients/:clientId?"
          element={
            <RequireRole allowedRoles={['ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR', 'AHLI_K3', 'PIMPINAN']}>
              <ClientsPage />
            </RequireRole>
          }
        />
        <Route
          path="objects/:objectId?"
          element={
            <RequireRole allowedRoles={['ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR', 'AHLI_K3', 'PIMPINAN']}>
              <ObjectsPage />
            </RequireRole>
          }
        />
        <Route
          path="orders"
          element={
            <RequireRole allowedRoles={['ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR', 'AHLI_K3', 'PIMPINAN']}>
              <OrdersPage />
            </RequireRole>
          }
        />
        <Route
          path="schedule"
          element={
            <RequireRole allowedRoles={['ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR', 'AHLI_K3', 'PIMPINAN']}>
              <SchedulePage />
            </RequireRole>
          }
        />
        <Route path="scheduling" element={<Navigate to="/app/schedule" replace />} />
        <Route path="inspections" element={<InspectionsRedirect />} />
        <Route
          path="bap"
          element={
            <RequireRole allowedRoles={['ADMIN_SISTEM', 'ADMIN_KANTOR', 'AHLI_K3', 'PIMPINAN']}>
              <BapPage />
            </RequireRole>
          }
        />
        <Route
          path="lhpp"
          element={
            <RequireRole allowedRoles={['ADMIN_SISTEM', 'ADMIN_KANTOR', 'AHLI_K3', 'INSPECTOR', 'PIMPINAN', 'MANAGER', 'MARKETING']}>
              <LhppPage />
            </RequireRole>
          }
        />
        <Route
          path="lhpp-monitoring"
          element={
            <RequireRole allowedRoles={['ADMIN_SISTEM', 'ADMIN_KANTOR', 'AHLI_K3', 'INSPECTOR', 'PIMPINAN', 'MANAGER', 'MARKETING']}>
              <LhppPage defaultView="monitoring" />
            </RequireRole>
          }
        />
        <Route
          path="history"
          element={
            <RequireRole allowedRoles={['ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR', 'AHLI_K3', 'PIMPINAN']}>
              <HistoryPage />
            </RequireRole>
          }
        />
        <Route
          path="distributions"
          element={
            <RequireRole allowedRoles={['ADMIN_SISTEM', 'ADMIN_KANTOR', 'PIMPINAN', 'MANAGER']}>
              <DocumentDistributionPage />
            </RequireRole>
          }
        />
        <Route
          path="suket"
          element={
            <RequireRole allowedRoles={['ADMIN_SISTEM', 'ADMIN_KANTOR', 'AHLI_K3', 'INSPECTOR', 'PIMPINAN', 'MANAGER', 'MARKETING']}>
              <SuketPage />
            </RequireRole>
          }
        />
        <Route
          path="certificate-monitoring"
          element={
            <RequireRole allowedRoles={['ADMIN_SISTEM', 'ADMIN_KANTOR', 'AHLI_K3', 'INSPECTOR', 'PIMPINAN', 'MANAGER', 'MARKETING']}>
              <SuketPage defaultView="monitoring" />
            </RequireRole>
          }
        />
        <Route
          path="reminders"
          element={
            <RequireRole allowedRoles={['ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR', 'PIMPINAN']}>
              <RemindersPage />
            </RequireRole>
          }
        />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route
          path="issues"
          element={
            <RequireRole allowedRoles={['ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR', 'INSPECTOR', 'AHLI_K3', 'PIMPINAN', 'MANAGER']}>
              <IssuesPage />
            </RequireRole>
          }
        />
        <Route
          path="users"
          element={
            <RequireRole allowedRoles={['ADMIN_SISTEM']}>
              <UsersPage />
            </RequireRole>
          }
        />
        <Route
          path="audit-logs"
          element={
            <RequireRole allowedRoles={['ADMIN_SISTEM', 'PIMPINAN']}>
              <AuditLogPage />
            </RequireRole>
          }
        />
        <Route path="audit-log" element={<Navigate to="/app/audit-logs" replace />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      <Route path="*" element={<RootRedirect />} />
    </Routes>
    </Suspense>
  );
}

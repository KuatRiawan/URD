import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Certificate, Plus, ShieldCheck, Users } from '@phosphor-icons/react';
import { EmptyState, ErrorBanner, LoadingState, PaginationBar } from '../../components/feedback/StateViews.jsx';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useConfirm, useToast } from '../../components/ui/FeedbackProvider.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { api } from '../../lib/api/axios.js';
import { UserFilterBar } from './components/UserFilterBar.jsx';
import { UserTable } from './components/UserTable.jsx';
import { CreateUserModal } from './components/CreateUserModal.jsx';
import { EditUserModal } from './components/EditUserModal.jsx';
import { RbacMatrixTab } from './components/RbacMatrixTab.jsx';
import { InspectorCompetencyTab } from './components/InspectorCompetencyTab.jsx';
import { UserDetailDrawer } from './components/UserDetailDrawer.jsx';

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = (searchParams.get('tab') || 'users').toLowerCase();
  const activeTab =
    rawTab === 'competency' || rawTab === 'competencies'
      ? 'competencies'
      : rawTab === 'rbac_matrix' || rawTab === 'rbac'
        ? 'rbac_matrix'
        : 'users';

  const setActiveTab = (nextTab) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextTab === 'users') next.delete('tab');
        else next.set('tab', nextTab);
        return next;
      },
      { replace: true }
    );
  };

  const [users, setUsers] = useState([]);
  const [focusSkpUserId, setFocusSkpUserId] = useState(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  // Modals & Drawers
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    fullName: '',
    username: '',
    email: '',
    role: 'MARKETING',
    phone: '',
    employeeId: '',
    password: ''
  });

  const [editUser, setEditUser] = useState(null);
  const [editForm, setEditForm] = useState({
    fullName: '',
    username: '',
    email: '',
    role: 'MARKETING',
    phone: '',
    employeeId: '',
    isActive: true,
    password: ''
  });

  const [viewUser, setViewUser] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.get('/users', {
        params: { q: q || undefined, role: roleFilter || undefined, page, limit: 20 }
      });
      setUsers(res.data?.items || []);
      setTotal(Number(res.data?.total || 0));
      if (!res.data?.items?.length && page > 1) setPage(page - 1);
    } catch (err) {
      setLoadError(err.response?.data?.error?.message || err.response?.data?.message || 'Gagal memuat daftar akun pengguna internal.');
    } finally {
      setLoading(false);
    }
  }, [q, roleFilter, page]);

  useEffect(() => {
    if (activeTab === 'users') {
      loadUsers();
    }
  }, [activeTab, loadUsers]);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/users', {
        ...createForm,
        employeeNo: createForm.employeeId || undefined
      });
      setCreateOpen(false);
      setCreateForm({
        fullName: '',
        username: '',
        email: '',
        role: 'MARKETING',
        phone: '',
        employeeId: '',
        password: ''
      });
      toast('Akun pengguna baru berhasil ditambahkan.', 'success');
      await loadUsers();
    } catch (err) {
      toast(err.response?.data?.error?.message || err.response?.data?.message || 'Gagal menambahkan akun pengguna.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditUser = (u) => {
    setEditUser(u);
    setEditForm({
      fullName: u.fullName,
      username: u.username || '',
      email: u.email || '',
      role: u.role,
      phone: u.phone || '',
      employeeId: u.employeeId || u.employeeNo || '',
      isActive: u.isActive,
      password: ''
    });
  };

  const handleUpdateUser = async (e) => {
    e.preventDefault();
    if (!editUser) return;

    if (editForm.role !== editUser.role) {
      const ok = await confirm({
        title: 'Konfirmasi Perubahan Peran RBAC',
        message: `Anda akan mengubah peran akun ${editUser.fullName} dari ${editUser.role} menjadi ${editForm.role}. Hak akses menu dan otorisasi API akan disesuaikan secara otomatis. Lanjutkan?`,
        confirmLabel: 'Ya, Ubah Peran RBAC',
        tone: 'default'
      });
      if (!ok) return;
    }

    setSubmitting(true);
    try {
      const payload = {
        fullName: editForm.fullName,
        username: editForm.username?.trim() || undefined,
        email: editForm.email?.trim() || undefined,
        role: editForm.role,
        phone: editForm.phone,
        employeeId: editForm.employeeId,
        employeeNo: editForm.employeeId,
        isActive: editForm.isActive
      };
      if (editForm.password.trim()) {
        payload.password = editForm.password;
      }
      await api.patch(`/users/${editUser.id}`, payload);
      setEditUser(null);
      toast(`Data pengguna ${editForm.fullName} berhasil diperbarui.`, 'success');
      await loadUsers();
    } catch (err) {
      toast(err.response?.data?.error?.message || err.response?.data?.message || 'Gagal memperbarui akun pengguna.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (u) => {
    if (u.id === currentUser?.id) {
      toast('Anda tidak dapat menonaktifkan akun Anda sendiri.', 'error');
      return;
    }
    const ok = await confirm({
      title: u.isActive ? 'Nonaktifkan Akun Pengguna' : 'Aktifkan Akun Pengguna',
      message: u.isActive
        ? `Akun ${u.fullName} tidak akan dapat masuk ke sistem setelah dinonaktifkan. Seluruh sesi aktif akan dihentikan.`
        : `Akun ${u.fullName} akan dapat kembali masuk ke sistem dengan peran ${u.role}.`,
      confirmLabel: u.isActive ? 'Ya, Nonaktifkan Akun' : 'Ya, Aktifkan Akun',
      tone: u.isActive ? 'danger' : 'default'
    });
    if (!ok) return;
    try {
      await api.patch(`/users/${u.id}`, { isActive: !u.isActive });
      toast(
        `Status akun ${u.fullName} berhasil diubah menjadi ${!u.isActive ? 'Aktif' : 'Nonaktif'}.`,
        'success'
      );
      setViewUser((prev) => (prev && prev.id === u.id ? { ...prev, isActive: !prev.isActive } : prev));
      await loadUsers();
    } catch (err) {
      toast(err.response?.data?.error?.message || err.response?.data?.message || 'Gagal mengubah status keaktifan akun.', 'error');
    }
  };

  const handleDeleteUser = async (u) => {
    if (u.id === currentUser?.id) {
      toast('Anda tidak dapat menghapus akun Anda sendiri.', 'error');
      return;
    }
    const ok = await confirm({
      title: 'Hapus Akun Pengguna',
      message: `Apakah Anda yakin ingin menghapus akun ${u.fullName} (${u.email}) secara permanen? Data yang telah dihapus tidak dapat dipulihkan.`,
      confirmLabel: 'Ya, Hapus Akun',
      tone: 'danger'
    });
    if (!ok) return;
    try {
      const res = await api.delete(`/users/${u.id}`);
      setViewUser(null);
      toast(res.data?.message || `Akun ${u.fullName} berhasil dihapus permanen.`, 'success');
      await loadUsers();
    } catch (err) {
      toast(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        'Gagal menghapus akun pengguna.',
        'error'
      );
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Manajemen Pengguna & Hak Akses"
        actions={
          activeTab === 'users' ? (
            <Button
              type="button"
              variant="primary"
              size="md"
              icon={Plus}
              onClick={() => setCreateOpen(true)}
            >
              Tambah Pengguna Baru
            </Button>
          ) : null
        }
      />



      {/* Navigasi Tab Halaman */}
      <div className="lg:hidden border-b border-black/[0.08] dark:border-white/[0.08] grid grid-cols-3 sm:flex items-center gap-1">
        {[
          { key: 'users', label: 'Pengguna', icon: Users },
          { key: 'competencies', label: 'SKP & Sertifikat', icon: Certificate },
          { key: 'rbac_matrix', label: 'Hak Akses', icon: ShieldCheck }
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              aria-pressed={isActive}
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex min-h-11 justify-center items-center gap-2 px-1 sm:px-4 py-2.5 text-xs sm:text-[13px] font-semibold border-b-2 -mb-px transition-colors cursor-pointer ${
                isActive
                  ? 'border-[#C81E1E] text-[#C81E1E] dark:text-rose-400'
                  : 'border-transparent text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <Icon className="hidden sm:block" size={16} weight={isActive ? 'duotone' : 'regular'} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Akun Pengguna Internal */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <UserFilterBar
            q={q}
            setQ={value => { setPage(1); setQ(value); }}
            roleFilter={roleFilter}
            setRoleFilter={value => { setPage(1); setRoleFilter(value); }}
          />

          {loading ? (
            <LoadingState label="Memuat daftar pengguna internal..." />
          ) : loadError ? (
            <ErrorBanner message={loadError} onRetry={loadUsers} />
          ) : users.length === 0 ? (
            <EmptyState
              title="Tidak ada pengguna ditemukan"
              description="Belum ada akun yang sesuai dengan kriteria pencarian atau filter yang dipilih."
            />
          ) : (
            <UserTable
              users={users}
              onViewUser={(u) => setViewUser(u)}
            />
          )}
          {!loading && !loadError && total > 20 && (
            <PaginationBar page={page} total={total} onPageChange={setPage} itemLabel="pengguna" />
          )}
        </div>
      )}

      {/* Tab 2: Matriks Peran & Akses RBAC */}
      {activeTab === 'rbac_matrix' && <RbacMatrixTab />}

      {/* Tab 3: Rekam Kompetensi & SKP */}
      {activeTab === 'competencies' && (
        <InspectorCompetencyTab
          focusUserId={focusSkpUserId}
          onClearFocus={() => setFocusSkpUserId(null)}
        />
      )}

      {/* Modals & Drawers */}
      <CreateUserModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        createForm={createForm}
        setCreateForm={setCreateForm}
        submitting={submitting}
        onSubmit={handleCreateUser}
      />

      <EditUserModal
        editUser={editUser}
        isCurrentUser={editUser?.id === currentUser?.id}
        onClose={() => setEditUser(null)}
        editForm={editForm}
        setEditForm={setEditForm}
        submitting={submitting}
        onSubmit={handleUpdateUser}
      />

      <UserDetailDrawer
        user={viewUser}
        open={Boolean(viewUser)}
        onClose={() => setViewUser(null)}
        onEdit={(u) => {
          setViewUser(null);
          openEditUser(u);
        }}
        onManageSkp={(u) => {
          if (['INSPECTOR', 'AHLI_K3', 'PIMPINAN', 'MANAGER'].includes(u?.role)) {
            setViewUser(null);
            setFocusSkpUserId(u.id);
            setActiveTab('competencies');
          }
        }}
        onToggleActive={handleToggleActive}
        onDelete={handleDeleteUser}
        isCurrentUser={viewUser?.id === currentUser?.id}
      />
    </div>
  );
}

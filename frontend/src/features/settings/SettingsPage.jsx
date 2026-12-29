import { useCallback, useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';
import {
  Camera,
  Certificate,
  IdentificationCard,
  Lock,
  SlidersHorizontal,
  User
} from '@phosphor-icons/react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useConfirm, useToast } from '../../components/ui/FeedbackProvider.jsx';
import { isStrongPassword } from '../../components/ui/PasswordStrengthIndicator.jsx';
import { api } from '../../lib/api/axios.js';
import { Button } from '../../components/ui/Button.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { ROLE_LABELS } from '../../lib/utils/format.js';
import { ProfileTab } from './components/ProfileTab.jsx';
import { SecurityTab } from './components/SecurityTab.jsx';
import { IdCardTab } from './components/IdCardTab.jsx';
import { AvatarCropModal } from './components/AvatarCropModal.jsx';
import { RoleSettingsTab } from './components/RoleSettingsTab.jsx';

export function SettingsPage() {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();
  const avatarFileInputRef = useRef(null);

  const PERSONAL_TABS = ['profile', 'security', 'id_card'];
  const hasRoleSpecificTab = ['ADMIN_SISTEM', 'AHLI_K3', 'INSPECTOR'].includes(user?.role);
  const rawParamTab = (searchParams.get('tab') || '').toLowerCase();
  const paramTab =
    rawParamTab === 'appearance'
      ? 'security'
      : rawParamTab === 'signature'
        ? 'profile'
        : rawParamTab;
  const activeTab =
    hasRoleSpecificTab && (paramTab === 'role_specific' || (!PERSONAL_TABS.includes(paramTab) && paramTab) || Boolean(searchParams.get('subtab')))
      ? 'role_specific'
      : PERSONAL_TABS.includes(paramTab)
        ? paramTab
        : user?.role === 'ADMIN_SISTEM'
          ? 'role_specific'
          : 'profile';

  // State Profil
  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName || '',
    username: user?.username || '',
    email: user?.email || '',
    phone: user?.phone || '',
    avatarUrl: user?.avatarUrl || '',
    signerTitle: user?.signerTitle || ''
  });
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState(null);
  const [profileError, setProfileError] = useState(null);
  const [signatureLoading, setSignatureLoading] = useState(false);
  const [pendingAvatarFile, setPendingAvatarFile] = useState(null);

  // State Kata Sandi
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState(null);
  const [passwordError, setPasswordError] = useState(null);

  useEffect(() => {
    if (rawParamTab === 'signature') {
      const t = setTimeout(() => {
        document.getElementById('signature-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 200);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [rawParamTab]);

  useEffect(() => {
    if (profileSuccess) {
      toast(profileSuccess, 'success');
      setProfileSuccess(null);
    }
  }, [profileSuccess, toast]);

  useEffect(() => {
    if (passwordSuccess) {
      toast(passwordSuccess, 'success');
      setPasswordSuccess(null);
    }
  }, [passwordSuccess, toast]);

  const [meData, setMeData] = useState(null);
  const profileTouchedRef = useRef(false);

  const updateProfileForm = useCallback((updater) => {
    profileTouchedRef.current = true;
    setProfileForm(updater);
  }, []);

  useEffect(() => {
    let mounted = true;
    async function fetchMe() {
      try {
        const { data } = await api.get('/auth/me');
        if (mounted && data?.user) {
          setMeData(data.user);
          if (!profileTouchedRef.current) {
            setProfileForm({
              fullName: data.user.fullName || '',
              username: data.user.username || '',
              email: data.user.email || '',
              phone: data.user.phone || '',
              avatarUrl: data.user.avatarUrl || '',
              signerTitle: data.user.signerTitle || ''
            });
          }
          updateUser(data.user);
        }
      } catch {
        // Fallback ke data user di context
      }
    }
    fetchMe();
    return () => {
      mounted = false;
    };
  }, [updateUser]);

  const handleAvatarUpload = async (file) => {
    if (!file) return;
    setProfileLoading(true);
    setProfileError(null);
    setProfileSuccess(null);
    try {
      const formData = new FormData();
      formData.append('avatar', file);
      const { data } = await api.post('/auth/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      updateProfileForm((prev) => ({ ...prev, avatarUrl: data.avatarUrl }));
      updateUser(data.user);
      setPendingAvatarFile(null);
      toast('Foto profil berhasil diunggah.', 'success');
    } catch (err) {
      const msg =
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        'Gagal mengunggah foto profil.';
      setProfileError(msg);
      toast(msg, 'error');
    } finally {
      setProfileLoading(false);
    }
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setProfileLoading(true);
    setProfileSuccess(null);
    setProfileError(null);

    try {
      const { data } = await api.put('/auth/profile', {
        fullName: profileForm.fullName,
        username: profileForm.username?.trim() || undefined,
        email: profileForm.email?.trim() || undefined,
        phone: profileForm.phone,
        avatarUrl: profileForm.avatarUrl || null,
        signerTitle: profileForm.signerTitle || null
      });
      profileTouchedRef.current = false;
      updateUser(data.user);
      setMeData((prev) => (prev ? { ...prev, ...data.user } : data.user));
      setProfileForm({
        fullName: data.user.fullName || '',
        username: data.user.username || '',
        email: data.user.email || '',
        phone: data.user.phone || '',
        avatarUrl: data.user.avatarUrl || '',
        signerTitle: data.user.signerTitle || ''
      });
      toast('Profil berhasil diperbarui.', 'success');
    } catch (err) {
      const msg =
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        'Gagal memperbarui profil. Silakan coba kembali.';
      setProfileError(msg);
      toast(msg, 'error');
    } finally {
      setProfileLoading(false);
    }
  };

  const handleResetProfile = () => {
    const source = meData || user;
    profileTouchedRef.current = false;
    setProfileError(null);
    setProfileForm({
      fullName: source?.fullName || '',
      username: source?.username || '',
      email: source?.email || '',
      phone: source?.phone || '',
      avatarUrl: source?.avatarUrl || '',
      signerTitle: source?.signerTitle || ''
    });
  };

  const handleSaveSignature = async ({ dataUrl, file, signerTitle }) => {
    setSignatureLoading(true);
    try {
      let data;
      if (file) {
        const formData = new FormData();
        formData.append('signature', file);
        if (signerTitle) formData.append('signerTitle', signerTitle);
        const res = await api.post('/auth/signature', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        data = res.data;
      } else if (dataUrl) {
        const res = await api.post('/auth/signature', { dataUrl, signerTitle });
        data = res.data;
      }
      if (data?.user) {
        updateUser(data.user);
        setMeData((prev) => (prev ? { ...prev, ...data.user } : data.user));
      }
      toast('Tanda tangan digital tersimpan berhasil diperbarui.', 'success');
      return true;
    } catch (err) {
      const msg =
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        'Gagal menyimpan tanda tangan.';
      toast(msg, 'error');
      return false;
    } finally {
      setSignatureLoading(false);
    }
  };

  const handleDeleteSignature = async () => {
    const ok = await confirm({
      title: 'Hapus Tanda Tangan Tersimpan?',
      message: 'Tanda tangan digital tersimpan Anda akan dihapus dari profil. Dokumen BAP/LHPP yang sudah final tidak akan berubah.',
      confirmLabel: 'Ya, Hapus',
      tone: 'danger'
    });
    if (!ok) return;
    setSignatureLoading(true);
    try {
      const { data } = await api.delete('/auth/signature');
      if (data?.user) {
        updateUser(data.user);
        setMeData((prev) => (prev ? { ...prev, ...data.user } : data.user));
      }
      toast('Tanda tangan digital tersimpan berhasil dihapus.', 'success');
    } catch (err) {
      const msg = err.response?.data?.error?.message || err.response?.data?.message || 'Gagal menghapus tanda tangan.';
      toast(msg, 'error');
    } finally {
      setSignatureLoading(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordLoading(true);
    setPasswordSuccess(null);
    setPasswordError(null);

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      const msg = 'Konfirmasi kata sandi baru tidak cocok.';
      setPasswordError(msg);
      toast(msg, 'error');
      setPasswordLoading(false);
      return;
    }

    if (!isStrongPassword(passwordForm.newPassword)) {
      const msg = 'Kata sandi baru minimal 8 karakter dan wajib mengandung kombinasi huruf, angka, dan simbol.';
      setPasswordError(msg);
      toast(msg, 'error');
      setPasswordLoading(false);
      return;
    }

    try {
      const { data } = await api.put('/auth/password', {
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword
      });
      const msg = data.message || 'Kata sandi berhasil diperbarui.';
      toast(msg, 'success');
      setPasswordForm({
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
      });
    } catch (err) {
      const msg = err?.response?.data?.error?.message || err?.response?.data?.message || 'Gagal mengubah kata sandi. Periksa kata sandi saat ini.';
      setPasswordError(msg);
      toast(msg, 'error');
    } finally {
      setPasswordLoading(false);
    }
  };

  const handlePreviewCompetencyFile = async (compId, fileType, fileName) => {
    if (!user?.id || !compId) return;
    const previewWindow = window.open('', '_blank');
    try {
      const res = await api.get(
        `/inspectors/${user.id}/competencies/${compId}/files/${fileType}`,
        { responseType: 'blob' }
      );
      const blob = new Blob([res.data], { type: res.headers?.['content-type'] || 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      if (previewWindow) {
        try { previewWindow.opener = null; } catch { /* ignore */ }
        previewWindow.location.href = url;
      } else {
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName || `${fileType}.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        toast('Pop-up diblokir browser. Berkas diunduh sebagai gantinya.', 'info');
      }
      setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    } catch (err) {
      try { previewWindow?.close(); } catch { /* ignore */ }
      toast(err.response?.data?.error?.message || 'Gagal membuka berkas kompetensi.', 'error');
    }
  };

  const setActiveTab = (tabKey) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', tabKey);
      next.delete('subtab');
      return next;
    });
  };

  const roleLabel = ROLE_LABELS[user?.role] || user?.role || 'Pengguna';
  const displayTitle = profileForm.signerTitle?.trim();
  const profileSubtitle =
    displayTitle && displayTitle.toLowerCase() !== roleLabel.toLowerCase()
      ? `${displayTitle} · ${roleLabel}`
      : roleLabel;

  const avatarSrc = profileForm.avatarUrl || user?.avatarUrl;
  const initials =
    (profileForm.fullName || user?.fullName || 'U')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0])
      .join('')
      .toUpperCase();

  const tabItems = [
    { key: 'profile', label: 'Profil', icon: User },
    { key: 'security', label: 'Kata Sandi', icon: Lock },
    { key: 'id_card', label: 'ID Card', icon: IdentificationCard },
    ...(hasRoleSpecificTab
      ? [
          {
            key: 'role_specific',
            label: user?.role === 'ADMIN_SISTEM' ? 'Konfigurasi Sistem' : 'Kredensial Ahli K3',
            icon: user?.role === 'ADMIN_SISTEM' ? SlidersHorizontal : Certificate
          }
        ]
      : [])
  ];

  const pageTitle =
    user?.role === 'ADMIN_SISTEM' ? 'Pengaturan Akun & Sistem' : 'Pengaturan Akun';

  return (
    <div className="space-y-5">
      <PageHeader title={pageTitle} />

      {/* Header Identitas Profil (seperti referensi) */}
      {activeTab !== 'role_specific' && (
        <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] px-5 py-4 sm:px-6 sm:py-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="h-16 w-16 rounded-full bg-[#C81E1E] text-white font-bold text-xl flex items-center justify-center overflow-hidden shrink-0 ring-2 ring-black/[0.06] dark:ring-white/[0.10]">
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={profileForm.fullName || user?.fullName}
                  className="h-full w-full object-cover"
                />
              ) : (
                initials
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                {profileForm.fullName || user?.fullName || 'Pengguna'}
              </h2>
              <p className="text-xs sm:text-sm text-[#6E6E73] dark:text-[#98989D] truncate mt-0.5">
                {profileSubtitle}
              </p>
            </div>
          </div>

          <div className="shrink-0">
            <input
              type="file"
              ref={avatarFileInputRef}
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) setPendingAvatarFile(file);
                e.target.value = '';
              }}
              className="hidden"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon={Camera}
              loading={profileLoading}
              onClick={() => avatarFileInputRef.current?.click()}
            >
              Ubah Foto
            </Button>
          </div>
        </div>
      )}

      {/* Tab Navigasi dengan Ikon & Garis Bawah */}
      <div className="lg:hidden border-b border-black/[0.08] dark:border-white/[0.08] flex items-center gap-1 overflow-x-auto">
        {tabItems.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-[13px] font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors cursor-pointer ${
                isActive
                  ? 'border-[#C81E1E] text-[#C81E1E] dark:text-rose-400'
                  : 'border-transparent text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <Icon size={16} weight={isActive ? 'duotone' : 'regular'} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Konten per Tab */}
      {activeTab === 'profile' && (
        <ProfileTab
          user={user}
          meData={meData}
          profileForm={profileForm}
          setProfileForm={updateProfileForm}
          profileLoading={profileLoading}
          profileError={profileError}
          onUpdateProfile={handleUpdateProfile}
          onResetProfile={handleResetProfile}
          onOpenIdCardTab={() => setActiveTab('id_card')}
          onSaveSignature={handleSaveSignature}
          onDeleteSignature={handleDeleteSignature}
          signatureLoading={signatureLoading}
          onPreviewCompetencyFile={handlePreviewCompetencyFile}
        />
      )}

      {activeTab === 'security' && (
        <SecurityTab
          passwordForm={passwordForm}
          setPasswordForm={setPasswordForm}
          passwordLoading={passwordLoading}
          passwordError={passwordError}
          onChangePassword={handleChangePassword}
        />
      )}

      {activeTab === 'id_card' && (
        <IdCardTab user={user} meData={meData} profileForm={profileForm} />
      )}

      {activeTab === 'role_specific' && (
        <RoleSettingsTab
          user={user}
          meData={meData}
          onPreviewCompetencyFile={handlePreviewCompetencyFile}
        />
      )}

      <AvatarCropModal
        open={Boolean(pendingAvatarFile)}
        file={pendingAvatarFile}
        loading={profileLoading}
        onClose={() => setPendingAvatarFile(null)}
        onConfirm={handleAvatarUpload}
      />
    </div>
  );
}

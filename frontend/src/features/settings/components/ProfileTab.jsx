import { Link } from 'react-router';
import {
  Certificate,
  DownloadSimple,
  FilePdf,
  Printer,
  WarningCircle
} from '@phosphor-icons/react';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { formatDate } from '../../../lib/utils/format.js';
import { IdCardVisual, useIdCardActions } from './IdCardTab.jsx';
import { SignatureTab } from './SignatureTab.jsx';

export function ProfileTab({
  user,
  meData,
  profileForm,
  setProfileForm,
  profileLoading,
  profileError,
  onUpdateProfile,
  onResetProfile,
  onOpenIdCardTab,
  onSaveSignature,
  onDeleteSignature,
  signatureLoading,
  onPreviewCompetencyFile
}) {
  const { exporting, handleDownloadPng, handlePrint } = useIdCardActions({
    user,
    meData,
    profileForm
  });

  const canHoldSkp = ['AHLI_K3', 'INSPECTOR', 'PIMPINAN', 'MANAGER'].includes(user?.role);
  const competencies = meData?.inspector?.competencies || [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Kiri: Form Profil + Tanda Tangan tepat di bawah Jabatan */}
      <div className="lg:col-span-7 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] p-6 space-y-5">
        <form id="profile-info-form" onSubmit={onUpdateProfile} className="space-y-4">
          {profileError && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-400 font-medium">
              <WarningCircle size={15} className="shrink-0 text-[#C81E1E]" weight="bold" />
              <span>{profileError}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="fullName"
              className="block text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5"
            >
              Nama Lengkap
            </label>
            <input
              id="fullName"
              type="text"
              required
              value={profileForm.fullName}
              onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
              className="w-full h-10 px-3.5 text-sm rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none focus:ring-2 focus:ring-[#C81E1E]/25 focus:border-[#C81E1E]"
              placeholder="Contoh: Ir. Budi Santoso"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="usernameProfile"
                className="block text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5"
              >
                Nama Pengguna
              </label>
              <input
                id="usernameProfile"
                type="text"
                required
                minLength={3}
                maxLength={60}
                value={profileForm.username || ''}
                onChange={(e) => setProfileForm({ ...profileForm, username: e.target.value })}
                className="w-full h-10 px-3.5 text-sm font-mono rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none focus:ring-2 focus:ring-[#C81E1E]/25 focus:border-[#C81E1E]"
                placeholder="nama.pengguna"
              />
            </div>

            <div>
              <label
                htmlFor="emailProfile"
                className="block text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5"
              >
                Email
              </label>
              <input
                id="emailProfile"
                type="email"
                required
                value={profileForm.email || ''}
                onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                className="w-full h-10 px-3.5 text-sm rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none focus:ring-2 focus:ring-[#C81E1E]/25 focus:border-[#C81E1E]"
                placeholder="nama@upayariksadaya.com"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="phone"
              className="block text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5"
            >
              Nomor Telepon
            </label>
            <input
              id="phone"
              type="text"
              value={profileForm.phone}
              onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
              className="w-full h-10 px-3.5 text-sm rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none focus:ring-2 focus:ring-[#C81E1E]/25 focus:border-[#C81E1E]"
              placeholder="Contoh: 0812-3456-7890"
            />
          </div>

          {canHoldSkp && (
            <div>
              <label
                htmlFor="signerTitleProfile"
                className="block text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5"
              >
                Jabatan (wajib untuk tanda tangan BAP/LHPP)
              </label>
              <input
                id="signerTitleProfile"
                type="text"
                value={profileForm.signerTitle || ''}
                onChange={(e) => setProfileForm({ ...profileForm, signerTitle: e.target.value })}
                className="w-full h-10 px-3.5 text-sm rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none focus:ring-2 focus:ring-[#C81E1E]/25 focus:border-[#C81E1E]"
                placeholder="Contoh: Ahli K3 Spesialis PAA"
              />
            </div>
          )}
        </form>

        {/* Tanda Tangan Digital hanya untuk peran yang menandatangani/mengesahkan BAP/LHPP */}
        {canHoldSkp && (
          <div id="signature-section" className="pt-1">
            <SignatureTab
              embedded
              user={user}
              profileForm={profileForm}
              onSaveSignature={onSaveSignature}
              onDeleteSignature={onDeleteSignature}
              signatureLoading={signatureLoading}
            />
          </div>
        )}

        {/* SKP & Sertifikat AK3 (Inspector / Ahli K3 & Manager pemegang SKP) */}
        {canHoldSkp && (
          <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.07] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Certificate size={15} weight="bold" className="text-[#C81E1E]" />
                <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  SKP &amp; Sertifikat Ahli K3
                </span>
              </div>
              {meData?.inspector?.employeeNo && (
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-black/[0.04] dark:bg-white/[0.06] text-[#6E6E73] dark:text-[#98989D]">
                  NIP: {meData.inspector.employeeNo}
                </span>
              )}
            </div>

            {competencies.length === 0 ? (
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D] bg-[#F5F5F7]/70 dark:bg-white/[0.03] rounded-xl px-3.5 py-2.5 border border-black/[0.06] dark:border-white/[0.08]">
                Belum ada SKP atau Sertifikat AK3 terdaftar. Penambahan SKP dikelola oleh Admin Sistem.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {competencies.map((comp, idx) => {
                  const daysLeft = comp.validUntil
                    ? Math.ceil((new Date(comp.validUntil) - new Date()) / 86400000)
                    : null;
                  const tone =
                    daysLeft === null
                      ? 'neutral'
                      : daysLeft < 0 || comp.isValid === false
                        ? 'danger'
                        : daysLeft <= 30
                          ? 'warning'
                          : 'success';
                  const statusLabel =
                    daysLeft === null
                      ? 'Tanpa Tanggal'
                      : daysLeft < 0 || comp.isValid === false
                        ? 'Kedaluwarsa'
                        : daysLeft <= 30
                          ? `Sisa ${daysLeft} hari`
                          : 'Aktif';

                  return (
                    <div
                      key={comp.id || idx}
                      className="rounded-xl border border-black/[0.07] dark:border-white/[0.09] bg-[#F5F5F7]/60 dark:bg-white/[0.03] p-3 space-y-1.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                            {comp.categoryCode ? `${comp.categoryCode} · ` : ''}
                            {comp.categoryName}
                          </p>
                          <p className="font-mono text-[11px] text-[#6E6E73] dark:text-[#98989D] truncate mt-0.5">
                            {comp.certificateNo}
                          </p>
                        </div>
                        <Badge tone={tone}>{statusLabel}</Badge>
                      </div>

                      <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D]">
                        Berlaku s/d {formatDate(comp.validUntil)}
                      </p>

                      {(comp.skpFileId || comp.licenseFileId) && onPreviewCompetencyFile && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {comp.skpFileId && (
                            <button
                              type="button"
                              onClick={() =>
                                onPreviewCompetencyFile(comp.id, 'skp', comp.skpFileName)
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-[#1C1F2B] border border-black/[0.08] dark:border-white/[0.12] text-[10px] font-semibold text-[#C81E1E] dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                            >
                              <FilePdf size={12} weight="bold" />
                              <span>Berkas SKP</span>
                            </button>
                          )}
                          {comp.licenseFileId && (
                            <button
                              type="button"
                              onClick={() =>
                                onPreviewCompetencyFile(comp.id, 'license', comp.licenseFileName)
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-[#1C1F2B] border border-black/[0.08] dark:border-white/[0.12] text-[10px] font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer"
                            >
                              <FilePdf size={12} weight="bold" />
                              <span>Lisensi AK3</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Button
              type="submit"
              form="profile-info-form"
              variant="primary"
              size="sm"
              loading={profileLoading}
            >
              Simpan Perubahan
            </Button>
            {onResetProfile && (
              <Button type="button" variant="ghost" size="sm" onClick={onResetProfile}>
                Batal
              </Button>
            )}
          </div>

          <Link
            to="/privacy"
            state={{ from: '/app/settings?tab=profile' }}
            className="text-xs text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white hover:underline"
          >
            Pemberitahuan Privasi
          </Link>
        </div>
      </div>

      {/* Kanan: Live Preview ID Card Karyawan */}
      <div className="lg:col-span-5 lg:sticky lg:top-6 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] p-5 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              ID Card Karyawan
            </h3>
            <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D]">
              Pratinjau otomatis dari profil Anda
            </p>
          </div>
          {onOpenIdCardTab && (
            <button
              type="button"
              onClick={onOpenIdCardTab}
              className="text-xs font-semibold text-[#C81E1E] dark:text-rose-400 hover:underline cursor-pointer shrink-0"
            >
              Depan &amp; Belakang &rarr;
            </button>
          )}
        </div>

        <div className="py-2 flex justify-center">
          <IdCardVisual user={user} meData={meData} profileForm={profileForm} side="front" compact />
        </div>

        <div className="flex items-center justify-center gap-2 pt-3 border-t border-black/[0.06] dark:border-white/[0.07]">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={DownloadSimple}
            loading={exporting}
            onClick={() => handleDownloadPng('front')}
          >
            Unduh PNG
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={Printer}
            loading={exporting}
            onClick={handlePrint}
          >
            Cetak / PDF
          </Button>
        </div>
      </div>
    </div>
  );
}

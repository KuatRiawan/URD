import { Fragment } from 'react';
import { CheckCircle, Eye, Minus, PencilSimple } from '@phosphor-icons/react';

const ROLES = [
  { code: 'ADMIN_SISTEM', label: 'Admin Sistem' },
  { code: 'ADMIN_KANTOR', label: 'Admin Kantor' },
  { code: 'AHLI_K3', label: 'Inspector / AK3' },
  { code: 'PIMPINAN', label: 'Manager' },
  { code: 'MARKETING', label: 'Marketing' }
];

const MATRIX_GROUPS = [
  {
    group: 'Operasional & Lapangan',
    rows: [
      { name: 'Booking & Order Masuk', perms: { ADMIN_SISTEM: 'full', ADMIN_KANTOR: 'manage', AHLI_K3: 'view', PIMPINAN: 'view', MARKETING: 'manage' } },
      { name: 'Jadwal & Penugasan', perms: { ADMIN_SISTEM: 'full', ADMIN_KANTOR: 'manage', AHLI_K3: 'view', PIMPINAN: 'view', MARKETING: 'manage' } },
      { name: 'Objek Uji K3', perms: { ADMIN_SISTEM: 'full', ADMIN_KANTOR: 'manage', AHLI_K3: 'view', PIMPINAN: 'view', MARKETING: 'manage' } },
      { name: 'Inspeksi & Dokumentasi', perms: { ADMIN_SISTEM: 'full', ADMIN_KANTOR: 'view', AHLI_K3: 'manage', PIMPINAN: 'view', MARKETING: 'none' } }
    ]
  },
  {
    group: 'Dokumen & Sertifikasi',
    rows: [
      { name: 'Dokumen LHPP & QC Admin', perms: { ADMIN_SISTEM: 'full', ADMIN_KANTOR: 'manage', AHLI_K3: 'manage', PIMPINAN: 'view', MARKETING: 'view' } },
      { name: 'Pengesahan Ahli K3 Spesialis*', perms: { ADMIN_SISTEM: 'none', ADMIN_KANTOR: 'none', AHLI_K3: 'manage', PIMPINAN: 'manage', MARKETING: 'none' } },
      { name: 'Berita Acara (BAP)', perms: { ADMIN_SISTEM: 'full', ADMIN_KANTOR: 'manage', AHLI_K3: 'manage', PIMPINAN: 'view', MARKETING: 'none' } },
      { name: 'Distribusi & BAST', perms: { ADMIN_SISTEM: 'full', ADMIN_KANTOR: 'manage', AHLI_K3: 'none', PIMPINAN: 'view', MARKETING: 'none' } },
      { name: 'Registri Suket K3', perms: { ADMIN_SISTEM: 'full', ADMIN_KANTOR: 'manage', AHLI_K3: 'view', PIMPINAN: 'view', MARKETING: 'view' } }
    ]
  },
  {
    group: 'Administrasi Sistem',
    rows: [
      { name: 'Pengguna & SKP AK3', perms: { ADMIN_SISTEM: 'full', ADMIN_KANTOR: 'view', AHLI_K3: 'none', PIMPINAN: 'view', MARKETING: 'none' } },
      { name: 'Log Audit', perms: { ADMIN_SISTEM: 'full', ADMIN_KANTOR: 'none', AHLI_K3: 'none', PIMPINAN: 'view', MARKETING: 'none' } },
      { name: 'Pengaturan dan Cadangan', perms: { ADMIN_SISTEM: 'full', ADMIN_KANTOR: 'none', AHLI_K3: 'none', PIMPINAN: 'none', MARKETING: 'none' } }
    ]
  }
];

function AccessBadge({ level }) {
  if (level === 'full') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
        <CheckCircle size={12} weight="fill" />
        Penuh
      </span>
    );
  }
  if (level === 'manage') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
        <PencilSimple size={12} weight="bold" />
        Kelola
      </span>
    );
  }
  if (level === 'view') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-600 dark:bg-white/[0.07] dark:text-slate-300">
        <Eye size={12} />
        Lihat
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center text-slate-300 dark:text-slate-600" title="Tidak memiliki akses">
      <Minus size={14} weight="bold" />
    </span>
  );
}

export function RbacMatrixTab() {
  return (
    <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden">
      <div className="px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
          Matriks Peran &amp; Hak Akses
        </h2>
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6E6E73] dark:text-[#98989D]">
          <AccessBadge level="full" />
          <AccessBadge level="manage" />
          <AccessBadge level="view" />
          <span className="inline-flex items-center gap-1">
            <Minus size={12} weight="bold" className="text-slate-400" />
            <span>Tanpa akses</span>
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#FAFAFC] dark:bg-[#1B1F2A] border-b border-black/[0.06] dark:border-white/[0.07] text-[11px] font-semibold text-[#6E6E73] dark:text-[#98989D]">
              <th className="py-3 px-4 min-w-[200px]">Modul</th>
              {ROLES.map((r) => (
                <th key={r.code} className="py-3 px-3 text-center whitespace-nowrap">
                  {r.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
            {MATRIX_GROUPS.map((grp) => (
              <Fragment key={grp.group}>
                <tr className="bg-[#F5F5F7]/70 dark:bg-white/[0.025]">
                  <td
                    colSpan={ROLES.length + 1}
                    className="py-2 px-4 text-[11px] font-bold text-[#6E6E73] dark:text-[#98989D]"
                  >
                    {grp.group}
                  </td>
                </tr>
                {grp.rows.map((row) => (
                  <tr
                    key={row.name}
                    className="hover:bg-[#F5F5F7]/50 dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="py-3 px-4 font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {row.name}
                    </td>
                    {ROLES.map((r) => (
                      <td key={r.code} className="py-3 px-3 text-center">
                        <AccessBadge level={row.perms[r.code]} />
                      </td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <div className="px-5 py-2.5 border-t border-black/[0.06] dark:border-white/[0.07] text-[11px] text-[#6E6E73] dark:text-[#98989D]">
        * Pengesahan LHPP hanya diizinkan bagi pengguna (Inspector atau Manager) yang memiliki kompetensi AK3 Spesialis aktif sesuai bidang alat dan ditugaskan pada LHPP tersebut.
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  Certificate,
  FilePdf,
  MagnifyingGlass,
  Plus,
  Trash
} from '@phosphor-icons/react';
import { EmptyState } from '../../../components/feedback/StateViews.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { formatDate } from '../../../lib/utils/format.js';

export function InspectorCompetencySection({
  inspectors,
  canManage,
  onOpenAddCompetency,
  onDeleteCompetency,
  onPreviewCompetencyFile
}) {
  const now = useMemo(() => new Date(), []);
  const [search, setSearch] = useState('');

  const filteredInspectors = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return inspectors;
    return inspectors.filter((insp) => {
      const matchUser =
        insp.fullName?.toLowerCase().includes(q) ||
        insp.email?.toLowerCase().includes(q) ||
        insp.employeeNo?.toLowerCase().includes(q);
      const matchComp = (insp.competencies || []).some(
        (c) =>
          c.categoryCode?.toLowerCase().includes(q) ||
          c.categoryName?.toLowerCase().includes(q) ||
          c.certificateNo?.toLowerCase().includes(q)
      );
      return matchUser || matchComp;
    });
  }, [inspectors, search]);

  const getSkpStatus = (comp) => {
    if (!comp.validUntil) {
      return { tone: 'neutral', label: 'Tanpa Tanggal', days: null };
    }
    const validDate = new Date(comp.validUntil);
    const days = Math.ceil((validDate - now) / (1000 * 60 * 60 * 24));

    if (days < 0 || comp.isValid === false) {
      return { tone: 'danger', label: 'Kedaluwarsa', days };
    }
    if (days <= 30) {
      return { tone: 'warning', label: `Segera Habis (${days} hari)`, days };
    }
    return { tone: 'success', label: 'Aktif', days };
  };

  return (
    <section className="bg-white dark:bg-[#151821] rounded-2xl border border-black/[0.06] dark:border-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)]">
      <div className="px-5 py-4 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
            Lisensi Sertifikat Ahli K3 &amp; SKP ({inspectors.length} Personel)
          </h2>
          <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-0.5">
            {canManage
              ? 'Pemegang sertifikat Ahli K3 aktif sesuai bidang berwenang mengesahkan LHPP.'
              : 'Penambahan dan penghapusan SKP dikelola oleh Admin Sistem. Pemegang sertifikat Ahli K3 aktif berwenang mengesahkan LHPP.'}
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <MagnifyingGlass
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#86868B]"
          />
          <input
            type="search"
            aria-label="Cari personel atau nomor SKP"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari personel, bidang, atau SKP..."
            className="w-full h-9 pl-8 pr-3 text-xs rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-[#F5F5F7]/60 dark:bg-white/[0.04] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:outline-none focus:bg-white dark:focus:bg-[#1C1F2B] focus:border-[#C81E1E]"
          />
        </div>
      </div>

      {filteredInspectors.length === 0 ? (
        <div className="p-6">
          <EmptyState
            title={inspectors.length === 0 ? 'Belum ada personel Ahli K3' : 'Personel tidak ditemukan'}
            description={
              inspectors.length === 0
                ? 'Tambahkan pengguna dengan peran Ahli K3 / Inspector pada menu Kelola Pengguna.'
                : 'Coba ubah kata kunci pencarian Anda.'
            }
          />
        </div>
      ) : (
        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
          {filteredInspectors.map((insp) => (
            <div
              key={insp.id}
              className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-[220px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-sm text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {insp.fullName}
                  </span>
                  {insp.employeeNo && (
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.08] text-[#6E6E73] dark:text-[#98989D]">
                      NIP: {insp.employeeNo}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">
                  {insp.email}
                  {insp.phone ? ` · ${insp.phone}` : ''}
                </p>
              </div>

              <div className="flex-1 flex flex-wrap items-center gap-2">
                {(insp.competencies || []).length === 0 ? (
                  <span className="text-xs text-[#6E6E73] dark:text-[#98989D] bg-[#F5F5F7] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] px-2.5 py-1 rounded-lg">
                    Belum memiliki SKP terdaftar
                  </span>
                ) : (
                  (insp.competencies || []).map((comp) => {
                    const status = getSkpStatus(comp);
                    return (
                      <div
                        key={comp.id}
                        className="inline-flex items-start gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.10] bg-[#F5F5F7]/50 dark:bg-white/[0.03] px-3 py-2 text-xs"
                      >
                        <Certificate
                          size={16}
                          weight="bold"
                          className={`mt-0.5 shrink-0 ${
                            status.tone === 'success'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : status.tone === 'warning'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-rose-600 dark:text-rose-400'
                          }`}
                        />
                        <div className="space-y-1">
                          <div className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center gap-1.5">
                            <span>{comp.categoryCode}</span>
                            <span className="text-slate-400 font-normal">·</span>
                            <span className="font-mono text-[11px] font-semibold">
                              {comp.certificateNo}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] flex flex-wrap items-center gap-1.5">
                            <span>Berlaku s.d. {formatDate(comp.validUntil)}</span>
                            <Badge tone={status.tone}>{status.label}</Badge>
                          </div>
                          {(comp.skpFileId || comp.licenseFileId) && onPreviewCompetencyFile && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {comp.skpFileId && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onPreviewCompetencyFile(insp.id, comp.id, 'skp', comp.skpFileName)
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
                                    onPreviewCompetencyFile(
                                      insp.id,
                                      comp.id,
                                      'license',
                                      comp.licenseFileName
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-[#1C1F2B] border border-black/[0.08] dark:border-white/[0.12] text-[10px] font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer"
                                >
                                  <FilePdf size={12} weight="bold" />
                                  <span>Lisensi Ahli K3</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => onDeleteCompetency(insp.id, comp.id)}
                            aria-label={`Hapus SKP ${comp.certificateNo}`}
                            className="ml-1 p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                          >
                            <Trash size={14} />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {canManage && (
                <div className="shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    icon={Plus}
                    onClick={() => onOpenAddCompetency(insp)}
                  >
                    Tambah SKP
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

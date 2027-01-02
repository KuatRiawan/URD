import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Certificate,
  FilePdf,
  IdentificationBadge,
  MagnifyingGlass,
  PencilSimple,
  Plus,
  Trash,
  UploadSimple
} from '@phosphor-icons/react';
import { api } from '../../../lib/api/axios.js';
import { Button } from '../../../components/ui/Button.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { useConfirm, useToast } from '../../../components/ui/FeedbackProvider.jsx';
import { formatDate } from '../../../lib/utils/format.js';

export function InspectorCompetencyTab({ focusUserId = null, onClearFocus = null }) {
  const confirm = useConfirm();
  const toast = useToast();
  const [inspectors, setInspectors] = useState([]);
  const [k3Categories, setK3Categories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [search, setSearch] = useState('');
  const [validityFilter, setValidityFilter] = useState('ALL'); // ALL | AKTIF | AKAN_HABIS | KEDALUWARSA | NONAKTIF

  useEffect(() => {
    if (feedback) {
      toast(feedback, 'success');
      setFeedback('');
    }
  }, [feedback, toast]);

  useEffect(() => {
    if (error) {
      toast(error, 'error');
      setError('');
    }
  }, [error, toast]);

  // Modal Tambah / Edit Kompetensi SKP
  const [competencyModal, setCompetencyModal] = useState(null);
  const [compForm, setCompForm] = useState({
    categoryId: 1,
    certificateNo: '',
    scope: '',
    isActive: true,
    validFrom: '',
    validUntil: '',
    skpFile: null,
    licenseFile: null
  });
  const [savingComp, setSavingComp] = useState(false);

  // Modal Edit Profil NIP / KTA Ahli K3
  const [profileModal, setProfileModal] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const loadInspectors = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [insRes, catRes] = await Promise.all([
        api.get('/inspectors', { params: { includeManagers: 1 } }),
        Promise.resolve(api.get('/objects/categories')).catch(() => ({ data: { items: [] } }))
      ]);
      setInspectors(insRes?.data?.items || []);
      const cats = catRes?.data?.items || catRes?.data?.categories || [];
      if (Array.isArray(cats) && cats.length > 0) {
        setK3Categories(cats);
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || 'Gagal memuat rekam kompetensi Ahli K3.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInspectors();
  }, [loadInspectors]);

  const stats = useMemo(() => {
    let totalSkp = 0;
    let activeSkp = 0;
    let expiringSkp = 0;
    let expiredSkp = 0;
    let inactiveSkp = 0;

    inspectors.forEach((ins) => {
      (ins.competencies || []).forEach((c) => {
        totalSkp += 1;
        const status = c.isActive === false ? 'NONAKTIF' : (c.validityStatus || (c.isValid === false ? 'KEDALUWARSA' : 'AKTIF'));
        if (status === 'NONAKTIF') inactiveSkp += 1;
        else if (status === 'KEDALUWARSA') expiredSkp += 1;
        else if (status === 'AKAN_HABIS') expiringSkp += 1;
        else activeSkp += 1;
      });
    });

    return { totalSkp, activeSkp, expiringSkp, expiredSkp, inactiveSkp };
  }, [inspectors]);

  const filteredInspectors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inspectors
      .filter((ins) => !focusUserId || ins.id === focusUserId)
      .map((ins) => {
        const visibleCompetencies = (ins.competencies || []).filter((c) => {
          if (validityFilter === 'ALL') return true;
          const st = c.validityStatus || (c.isActive === false ? 'NONAKTIF' : c.isValid === false ? 'KEDALUWARSA' : 'AKTIF');
          return st === validityFilter;
        });
        return { ...ins, visibleCompetencies };
      })
      .filter((ins) => {
        if (validityFilter !== 'ALL' && ins.visibleCompetencies.length === 0) return false;
        if (!q) return true;
        const matchUser =
          ins.fullName?.toLowerCase().includes(q) ||
          ins.email?.toLowerCase().includes(q) ||
          ins.employeeNo?.toLowerCase().includes(q);
        const matchComp = ins.visibleCompetencies.some(
          (c) =>
            (c.categoryCode || c.category_code || '').toLowerCase().includes(q) ||
            (c.categoryName || c.category_name || '').toLowerCase().includes(q) ||
            (c.certificateNo || '').toLowerCase().includes(q) ||
            (c.scope || '').toLowerCase().includes(q)
        );
        return matchUser || matchComp;
      });
  }, [inspectors, focusUserId, validityFilter, search]);

  const openAddCompetency = (ins) => {
    setCompetencyModal({
      mode: 'ADD',
      inspectorId: ins.id,
      inspectorName: ins.fullName
    });
    setCompForm({
      categoryId: k3Categories[0]?.id || 1,
      certificateNo: '',
      scope: '',
      isActive: true,
      validFrom: '',
      validUntil: '',
      skpFile: null,
      licenseFile: null
    });
  };

  const openEditCompetency = (ins, comp) => {
    setCompetencyModal({
      mode: 'EDIT',
      inspectorId: ins.id,
      inspectorName: ins.fullName,
      compId: comp.id
    });
    setCompForm({
      categoryId: comp.categoryId || k3Categories[0]?.id || 1,
      certificateNo: comp.certificateNo || '',
      scope: comp.scope || '',
      isActive: comp.isActive !== false,
      validFrom: comp.validFrom ? String(comp.validFrom).slice(0, 10) : '',
      validUntil: comp.validUntil ? String(comp.validUntil).slice(0, 10) : '',
      skpFile: null,
      licenseFile: null
    });
  };

  const handlePreviewFile = async (inspectorId, compId, fileType, fileName) => {
    const previewWindow = window.open('', '_blank');
    try {
      const res = await api.get(
        `/inspectors/${inspectorId}/competencies/${compId}/files/${fileType}`,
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
        setError('Pop-up diblokir browser. Berkas diunduh sebagai gantinya.');
      }
      setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    } catch (err) {
      try { previewWindow?.close(); } catch { /* ignore */ }
      setError(err.response?.data?.error?.message || 'Gagal membuka berkas kompetensi.');
    }
  };

  const handleSaveCompetency = async (e) => {
    e.preventDefault();
    if (!competencyModal?.inspectorId) return;
    setSavingComp(true);
    setError('');
    try {
      const hasFiles = Boolean(compForm.skpFile || compForm.licenseFile);
      let body;
      let config;
      if (hasFiles) {
        const fd = new FormData();
        fd.append('categoryId', String(Number(compForm.categoryId)));
        fd.append('certificateNo', compForm.certificateNo.trim());
        fd.append('scope', compForm.scope.trim());
        fd.append('isActive', String(compForm.isActive !== false));
        if (compForm.validFrom) fd.append('validFrom', compForm.validFrom);
        fd.append('validUntil', compForm.validUntil);
        if (compForm.skpFile) fd.append('skpFile', compForm.skpFile);
        if (compForm.licenseFile) fd.append('licenseFile', compForm.licenseFile);
        body = fd;
        config = { headers: { 'Content-Type': 'multipart/form-data' } };
      } else {
        body = {
          categoryId: Number(compForm.categoryId),
          certificateNo: compForm.certificateNo.trim(),
          scope: compForm.scope.trim() || null,
          isActive: compForm.isActive !== false,
          validFrom: compForm.validFrom || null,
          validUntil: compForm.validUntil
        };
      }

      if (competencyModal.mode === 'EDIT' && competencyModal.compId) {
        await api.patch(
          `/inspectors/${competencyModal.inspectorId}/competencies/${competencyModal.compId}`,
          body,
          config
        );
        setFeedback(`Lisensi SKP ${compForm.certificateNo.trim()} berhasil diperbarui untuk ${competencyModal.inspectorName}.`);
      } else {
        await api.post(`/inspectors/${competencyModal.inspectorId}/competencies`, body, config);
        setFeedback(`Lisensi SKP baru berhasil ditambahkan untuk ${competencyModal.inspectorName}.`);
      }

      setCompetencyModal(null);
      await loadInspectors();
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || 'Gagal menyimpan kompetensi Ahli K3.');
    } finally {
      setSavingComp(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!profileModal?.inspectorId) return;
    setSavingProfile(true);
    setError('');
    try {
      await api.patch(`/inspectors/${profileModal.inspectorId}`, {
        employeeNo: profileModal.employeeNo,
        notes: profileModal.notes
      });
      setFeedback(`Data kepegawaian Ahli K3 ${profileModal.inspectorName} berhasil diperbarui.`);
      setProfileModal(null);
      await loadInspectors();
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || 'Gagal memperbarui data kepegawaian Ahli K3.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDeleteCompetency = async (inspectorId, compId, certNo) => {
    const ok = await confirm({
      title: 'Hapus Sertifikat Kompetensi SKP',
      message: `Hapus sertifikat kompetensi SKP No. ${certNo}? Personel tidak lagi dapat mengesahkan LHPP pada bidang tersebut.`,
      confirmLabel: 'Ya, Hapus Lisensi SKP',
      tone: 'danger'
    });
    if (!ok) return;
    setError('');
    try {
      await api.delete(`/inspectors/${inspectorId}/competencies/${compId}`);
      setFeedback(`Kompetensi SKP No. ${certNo} berhasil dihapus.`);
      await loadInspectors();
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal menghapus kompetensi.');
    }
  };

  const filterPills = [
    { key: 'ALL', label: 'Semua', count: stats.totalSkp },
    { key: 'AKTIF', label: 'Aktif', count: stats.activeSkp },
    { key: 'AKAN_HABIS', label: 'Akan Habis', count: stats.expiringSkp },
    { key: 'KEDALUWARSA', label: 'Kedaluwarsa', count: stats.expiredSkp },
    ...(stats.inactiveSkp > 0 ? [{ key: 'NONAKTIF', label: 'Nonaktif', count: stats.inactiveSkp }] : [])
  ];

  return (
    <div className="space-y-4">
      <section className="bg-white dark:bg-[#151821] rounded-2xl border border-black/[0.06] dark:border-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)]">
        {/* Toolbar Filter & Pencarian Bersih */}
        <div className="px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {filterPills.map((pill) => {
              const active = validityFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setValidityFilter(pill.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#C81E1E] text-white'
                      : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#6E6E73] dark:text-[#98989D] hover:bg-black/[0.08] dark:hover:bg-white/[0.10]'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                      active
                        ? 'bg-red-900 text-white'
                        : 'bg-black/[0.06] dark:bg-white/[0.08] text-[#1D1D1F] dark:text-[#F5F5F7]'
                    }`}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto">
            {focusUserId && onClearFocus && (
              <button
                type="button"
                onClick={onClearFocus}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] font-semibold text-amber-900 dark:text-amber-200 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <span>Menampilkan 1 personel terpilih</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            <div className="relative w-full lg:w-72">
              <MagnifyingGlass
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#86868B] pointer-events-none"
              />
              <input
                type="search"
                aria-label="Cari personel, NIP, atau nomor SKP"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari personel, NIP, atau nomor SKP..."
                className="w-full h-9 pl-8 pr-3 text-xs rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-[#F5F5F7]/60 dark:bg-white/[0.04] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:outline-none focus:bg-white dark:focus:bg-[#1C1F2B] focus:border-[#C81E1E]"
              />
            </div>
          </div>
        </div>

        {/* Daftar Personel & SKP dalam Satu Kartu Terpadu */}
        {loading ? (
          <div className="p-8 text-center text-xs text-[#6E6E73] dark:text-[#98989D]">
            Memuat rekam kredensial Ahli K3...
          </div>
        ) : filteredInspectors.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#6E6E73] dark:text-[#98989D]">
            {inspectors.length === 0
              ? 'Belum ada akun Inspector / Ahli K3 terdaftar.'
              : 'Tidak ada data SKP yang sesuai filter atau pencarian.'}
          </div>
        ) : (
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
            {filteredInspectors.map((ins) => (
              <div
                key={ins.id}
                className="p-4 sm:px-5 flex flex-col xl:flex-row xl:items-start justify-between gap-4"
              >
                {/* Identitas Personel */}
                <div className="flex items-start gap-3 min-w-[230px] xl:w-[250px] shrink-0">
                  <span className="h-9 w-9 rounded-full bg-[#C81E1E] text-white flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                    {ins.fullName?.slice(0, 2).toUpperCase() || 'AK'}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-sm text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                        {ins.fullName}
                      </span>
                      {['PIMPINAN', 'MANAGER'].includes(ins.role) && (
                        <Badge tone="info" size="xs">
                          Manager
                        </Badge>
                      )}
                      <Badge tone={ins.isActive ? 'success' : 'danger'} size="xs">
                        {ins.isActive ? 'Aktif' : 'Nonaktif'}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D] truncate mt-0.5">
                      {ins.email}
                    </p>
                    <p className="text-[11px] font-mono text-[#6E6E73] dark:text-[#98989D] mt-0.5">
                      NIP: <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">{ins.employeeNo || '-'}</strong>
                    </p>
                  </div>
                </div>

                {/* Daftar SKP & Berkas */}
                <div className="flex-1 flex flex-wrap items-start gap-2">
                  {ins.visibleCompetencies.length === 0 ? (
                    <span className="text-xs text-[#6E6E73] dark:text-[#98989D] bg-[#F5F5F7] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] px-3 py-1.5 rounded-xl">
                      Belum ada SKP terdaftar
                    </span>
                  ) : (
                    ins.visibleCompetencies.map((c) => {
                      const status = c.validityStatus || (c.isActive === false ? 'NONAKTIF' : c.isValid === false ? 'KEDALUWARSA' : 'AKTIF');
                      const tone =
                        status === 'NONAKTIF'
                          ? 'neutral'
                          : status === 'KEDALUWARSA'
                            ? 'danger'
                            : status === 'AKAN_HABIS'
                              ? 'warning'
                              : 'success';
                      const label =
                        status === 'NONAKTIF'
                          ? 'Nonaktif'
                          : status === 'KEDALUWARSA'
                            ? 'Kedaluwarsa'
                            : status === 'AKAN_HABIS'
                              ? 'Akan Habis'
                              : 'Aktif';
                      const code = c.categoryCode || c.category_code || '';

                      return (
                        <div
                          key={c.id}
                          className="inline-flex items-start gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.10] bg-[#F5F5F7]/50 dark:bg-white/[0.03] px-3 py-2 text-xs"
                        >
                          <Certificate
                            size={15}
                            weight="bold"
                            className={`mt-0.5 shrink-0 ${
                              tone === 'success'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : tone === 'warning'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-rose-600 dark:text-rose-400'
                            }`}
                          />
                          <div className="space-y-1">
                            <div className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center gap-1.5">
                              {code && <span>{code}</span>}
                              {code && <span className="text-slate-400 font-normal">·</span>}
                              <span className="font-mono text-[11px] font-semibold">
                                {c.certificateNo}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] flex flex-wrap items-center gap-1.5">
                              <span>s/d {formatDate(c.validUntil)}</span>
                              <Badge tone={tone} size="xs">{label}</Badge>
                            </div>
                            {c.scope && (
                              <div className="text-[10px] text-[#6E6E73] dark:text-[#98989D] max-w-[240px] truncate" title={c.scope}>
                                Ruang lingkup: {c.scope}
                              </div>
                            )}
                            {(c.skpFileId || c.licenseFileId) && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                {c.skpFileId && (
                                  <button
                                    type="button"
                                    onClick={() => handlePreviewFile(ins.id, c.id, 'skp', c.skpFileName)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-[#1C1F2B] border border-black/[0.08] dark:border-white/[0.12] text-[10px] font-semibold text-[#C81E1E] dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                  >
                                    <FilePdf size={11} weight="bold" />
                                    <span>SKP</span>
                                  </button>
                                )}
                                {c.licenseFileId && (
                                  <button
                                    type="button"
                                    onClick={() => handlePreviewFile(ins.id, c.id, 'license', c.licenseFileName)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-[#1C1F2B] border border-black/[0.08] dark:border-white/[0.12] text-[10px] font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer"
                                  >
                                    <FilePdf size={11} weight="bold" />
                                    <span>Lisensi AK3</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-0.5 ml-1">
                            <button
                              type="button"
                              onClick={() => openEditCompetency(ins, c)}
                              className="inline-grid size-11 sm:size-8 place-items-center text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                              title="Edit / Perpanjang SKP"
                              aria-label={`Edit SKP ${c.certificateNo}`}
                            >
                              <PencilSimple size={13} weight="bold" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCompetency(ins.id, c.id, c.certificateNo)}
                              className="inline-grid size-11 sm:size-8 place-items-center text-slate-500 hover:text-rose-600 cursor-pointer"
                              title="Hapus SKP"
                              aria-label={`Hapus SKP ${c.certificateNo}`}
                            >
                              <Trash size={13} />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Aksi Baris */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    icon={IdentificationBadge}
                    onClick={() =>
                      setProfileModal({
                        inspectorId: ins.id,
                        inspectorName: ins.fullName,
                        employeeNo: ins.employeeNo || '',
                        notes: ins.notes || ''
                      })
                    }
                  >
                    NIP/KTA
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="secondary"
                    icon={Plus}
                    onClick={() => openAddCompetency(ins)}
                  >
                    Tambah Lisensi SKP
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Modal Tambah / Edit Lisensi SKP */}
      {competencyModal && (
        <Modal
          open={Boolean(competencyModal)}
          onClose={() => setCompetencyModal(null)}
          title={
            competencyModal.mode === 'EDIT'
              ? `Perbarui / Perpanjang SKP: ${competencyModal.inspectorName}`
              : `Tambah Lisensi SKP: ${competencyModal.inspectorName}`
          }
          subtitle="Berkas SKP & Sertifikat AK3 yang diunggah otomatis tampil di profil Inspector."
        >
          <form onSubmit={handleSaveCompetency} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5">
                Bidang Riksa Uji K3 *
              </label>
              <select
                value={compForm.categoryId}
                onChange={(e) => setCompForm({ ...compForm, categoryId: e.target.value })}
                className="w-full h-10 px-3 border border-black/[0.10] dark:border-white/[0.12] rounded-xl bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] font-medium"
              >
                {k3Categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    [{c.code}] {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5">
                Nomor Surat Keputusan Penunjukan (SKP) / Sertifikat *
              </label>
              <input
                type="text"
                required
                value={compForm.certificateNo}
                onChange={(e) => setCompForm({ ...compForm, certificateNo: e.target.value })}
                placeholder="Contoh: KEP.P.5/345/AS.02.01/III/2024"
                className="w-full h-10 px-3 border border-black/[0.10] dark:border-white/[0.12] rounded-xl bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] font-mono"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5">
                  Ruang Lingkup Kompetensi (Opsional)
                </label>
                <input
                  type="text"
                  value={compForm.scope}
                  onChange={(e) => setCompForm({ ...compForm, scope: e.target.value })}
                  placeholder="Contoh: Pesawat Angkat / Overhead Crane"
                  className="w-full h-10 px-3 border border-black/[0.10] dark:border-white/[0.12] rounded-xl bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5">
                  Status Kompetensi
                </label>
                <select
                  value={compForm.isActive ? 'true' : 'false'}
                  onChange={(e) => setCompForm({ ...compForm, isActive: e.target.value === 'true' })}
                  className="w-full h-10 px-3 border border-black/[0.10] dark:border-white/[0.12] rounded-xl bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] font-medium"
                >
                  <option value="true">Aktif (Dapat Mengesahkan LHPP)</option>
                  <option value="false">Nonaktif (Ditangguhkan)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5">
                  Tanggal Mulai Berlaku
                </label>
                <input
                  type="date"
                  value={compForm.validFrom}
                  onChange={(e) => setCompForm({ ...compForm, validFrom: e.target.value })}
                  className="w-full h-10 px-3 border border-black/[0.10] dark:border-white/[0.12] rounded-xl bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5">
                  Tanggal Berakhir Berlaku *
                </label>
                <input
                  type="date"
                  required
                  value={compForm.validUntil}
                  onChange={(e) => setCompForm({ ...compForm, validUntil: e.target.value })}
                  className="w-full h-10 px-3 border border-black/[0.10] dark:border-white/[0.12] rounded-xl bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-dashed border-black/[0.14] dark:border-white/[0.16] bg-[#F5F5F7]/60 dark:bg-white/[0.03] p-3 space-y-1">
                <label className="block font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Berkas SKP (PDF / Gambar)
                </label>
                <label className="flex items-center gap-1.5 text-[11px] text-[#6E6E73] dark:text-[#98989D] cursor-pointer hover:text-[#C81E1E]">
                  <UploadSimple size={14} weight="bold" className="shrink-0" />
                  <span className="truncate">
                    {compForm.skpFile ? compForm.skpFile.name : 'Pilih berkas SKP...'}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    onChange={(e) =>
                      setCompForm({ ...compForm, skpFile: e.target.files?.[0] || null })
                    }
                    className="hidden"
                  />
                </label>
                <p className="text-[10px] leading-snug text-[#6E6E73] dark:text-[#98989D]">
                  Format JPG/PNG otomatis dilampirkan sebagai halaman SKP Ahli K3 pada dokumen LHPP (PDF &amp; Word).
                </p>
              </div>

              <div className="rounded-xl border border-dashed border-black/[0.14] dark:border-white/[0.16] bg-[#F5F5F7]/60 dark:bg-white/[0.03] p-3 space-y-1">
                <label className="block font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Sertifikat / Lisensi AK3
                </label>
                <label className="flex items-center gap-1.5 text-[11px] text-[#6E6E73] dark:text-[#98989D] cursor-pointer hover:text-[#C81E1E]">
                  <UploadSimple size={14} weight="bold" className="shrink-0" />
                  <span className="truncate">
                    {compForm.licenseFile ? compForm.licenseFile.name : 'Pilih berkas lisensi...'}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    onChange={(e) =>
                      setCompForm({ ...compForm, licenseFile: e.target.files?.[0] || null })
                    }
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setCompetencyModal(null)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                loading={savingComp}
              >
                {competencyModal.mode === 'EDIT' ? 'Simpan Perubahan SKP' : 'Simpan Lisensi SKP'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal Edit NIP / KTA Ahli K3 */}
      {profileModal && (
        <Modal
          open={Boolean(profileModal)}
          onClose={() => setProfileModal(null)}
          title={`Identitas Kepegawaian Ahli K3: ${profileModal.inspectorName}`}
        >
          <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5">
                Nomor Induk Pegawai (NIP) / Nomor KTA Ahli K3 *
              </label>
              <input
                type="text"
                required
                value={profileModal.employeeNo}
                onChange={(e) => setProfileModal({ ...profileModal, employeeNo: e.target.value })}
                placeholder="Contoh: URD-AK3-001"
                className="w-full h-10 px-3 border border-black/[0.10] dark:border-white/[0.12] rounded-xl bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5">
                Catatan Penugasan / Spesialisasi Lapangan
              </label>
              <textarea
                rows={3}
                value={profileModal.notes}
                onChange={(e) => setProfileModal({ ...profileModal, notes: e.target.value })}
                placeholder="Catatan kualifikasi tambahan atau spesialisasi alat..."
                className="w-full px-3 py-2 border border-black/[0.10] dark:border-white/[0.12] rounded-xl bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7]"
              />
            </div>

            <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setProfileModal(null)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                loading={savingProfile}
              >
                Simpan NIP / KTA
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

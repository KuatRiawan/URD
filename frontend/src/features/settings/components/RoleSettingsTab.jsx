import { CheckCircle, FilePdf } from '@phosphor-icons/react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../../components/ui/Card.jsx';
import { formatDate } from '../../../lib/utils/format.js';
import { SuperAdminConsole } from './SuperAdminConsole.jsx';

export function RoleSettingsTab({ user, meData, onPreviewCompetencyFile }) {
  return (
    <div className="space-y-6">
      {/* A. Role: ADMIN_SISTEM */}
      {user?.role === 'ADMIN_SISTEM' && <SuperAdminConsole />}

      {/* B. Role: AHLI_K3 / INSPECTOR */}
      {['AHLI_K3', 'INSPECTOR'].includes(user?.role) && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Kredensial Penunjukan Ahli K3</CardTitle>
              <CardDescription>
                Surat Keputusan Penunjukan (SKP) dan Sertifikat AK3 yang terdaftar (dikelola oleh Admin Sistem).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#F5F5F7]/70 dark:bg-white/[0.03]">
                  <span className="text-[11px] font-semibold text-[#6E6E73] dark:text-slate-400">
                    Nomor Pegawai / KTA
                  </span>
                  <p className="font-semibold text-sm text-[#1D1D1F] dark:text-slate-100 mt-1">
                    {meData?.inspector?.employeeNo || 'Belum tercatat'}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#F5F5F7]/70 dark:bg-white/[0.03]">
                  <span className="text-[11px] font-semibold text-[#6E6E73] dark:text-slate-400">
                    Otorisasi Form Pengujian
                  </span>
                  <p className="font-semibold text-sm text-emerald-600 dark:text-emerald-400 mt-1 flex items-center gap-1.5">
                    <CheckCircle size={15} weight="fill" />
                    Form Lapangan, Dokumentasi LHPP &amp; TTD Digital BAP
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-[#1D1D1F] dark:text-slate-200 mb-2">
                  Bidang Kompetensi Riksa Uji Terdaftar:
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {meData?.inspector?.competencies?.length > 0 ? (
                    meData.inspector.competencies.map((comp, i) => (
                      <div
                        key={comp.id || i}
                        className="p-3 rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#1C1E26] text-xs space-y-1"
                      >
                        <span className="font-semibold text-[#1D1D1F] dark:text-slate-100 block">
                          {comp.categoryCode ? `${comp.categoryCode} · ` : ''}
                          {comp.categoryName}
                        </span>
                        <span className="text-[11px] font-mono text-[#6E6E73] dark:text-slate-400 block">
                          No. {comp.certificateNo}
                        </span>
                        <span className="text-[10px] text-amber-600 dark:text-amber-400 block">
                          Berlaku s/d: {formatDate(comp.validUntil)}
                        </span>
                        {(comp.skpFileId || comp.licenseFileId) && onPreviewCompetencyFile && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {comp.skpFileId && (
                              <button
                                type="button"
                                onClick={() =>
                                  onPreviewCompetencyFile(comp.id, 'skp', comp.skpFileName)
                                }
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F5F5F7] dark:bg-white/[0.06] border border-black/[0.08] dark:border-white/[0.12] text-[10px] font-semibold text-[#C81E1E] dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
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
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F5F5F7] dark:bg-white/[0.06] border border-black/[0.08] dark:border-white/[0.12] text-[10px] font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer"
                              >
                                <FilePdf size={12} weight="bold" />
                                <span>Lisensi AK3</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-[#6E6E73] dark:text-[#98989D] col-span-full">
                      Belum ada kompetensi SKP tercatat pada akun ini.
                    </p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

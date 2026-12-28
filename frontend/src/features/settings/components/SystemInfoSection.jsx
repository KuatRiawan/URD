import { roleDescriptions } from '../../users/roleDescriptions.js';
import {
  CheckCircle,
  Database,
  HardDrives,
  ShieldCheck,
  WarningCircle
} from '@phosphor-icons/react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/Card.jsx';
import { formatDateTime } from '../../../lib/utils/format.js';

export function SystemInfoSection({ systemOverview }) {
  const info = systemOverview?.systemInfo || {};

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
      {/* Kolom 1: Lingkungan Database & Infrastruktur */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <HardDrives size={20} className="text-[#C81E1E]" weight="bold" />
            <CardTitle>Status Basis Data</CardTitle>
          </div>
          <CardDescription>
            Versi, kapasitas, dan perlindungan data.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2 items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Perlindungan riwayat audit</span>
            <span
              className={`font-bold flex items-center gap-1 ${
                info.auditTriggerActive === false
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {info.auditTriggerActive === false ? (
                <WarningCircle size={15} weight="fill" />
              ) : (
                <CheckCircle size={15} weight="fill" />
              )}
              {info.auditTriggerName || 'audit_logs_no_update'}{' '}
              ({info.auditTriggerActive === false ? 'Tidak Terdeteksi' : 'Aktif'})
            </span>
          </div>

          <div className="flex flex-wrap gap-2 items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Sistem basis data</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {info.databaseVersion || 'PostgreSQL'}
            </span>
          </div>

          <div className="flex flex-wrap gap-2 items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Ukuran basis data</span>
            <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
              {info.databaseSize || '-'}
            </span>
          </div>

          <div className="flex flex-wrap gap-2 items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Jumlah tabel</span>
            <span className="font-bold text-slate-800 dark:text-slate-200">
              {info.totalTables != null ? `${info.totalTables} Tabel Terstruktur` : '-'}
            </span>
          </div>

          <div className="flex flex-wrap gap-2 items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Jumlah cadangan</span>
            <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
              {info.totalBackups || 0} Snapshot
            </span>
          </div>

          <div className="flex flex-wrap gap-2 items-center justify-between py-2">
            <span className="text-slate-500 dark:text-slate-400">Waktu Sinkronisasi Server:</span>
            <span className="font-mono text-slate-700 dark:text-slate-300">
              {info.serverTime ? formatDateTime(info.serverTime) : formatDateTime(new Date().toISOString())}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Kolom 2: Arsitektur Peran & Pemisahan Tanggung Jawab */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck size={20} className="text-[#C81E1E]" weight="bold" />
            <CardTitle>Peran dan Tanggung Jawab</CardTitle>
          </div>
          <CardDescription>
            Pengesahan LHPP memerlukan penugasan dan kompetensi Ahli K3 Spesialis yang aktif sesuai bidang.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5">
          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
            <div className="flex items-center justify-between mb-0.5">
              <span className="font-bold text-purple-700 dark:text-purple-300">Admin Sistem</span>
              <span className="text-[10px] font-mono text-slate-400">Administrasi</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              {roleDescriptions.ADMIN_SISTEM}
            </p>
          </div>

          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
            <div className="flex items-center justify-between mb-0.5">
              <span className="font-bold text-blue-700 dark:text-blue-300">Admin Kantor</span>
              <span className="text-[10px] font-mono text-slate-400">QC dan distribusi</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              {roleDescriptions.ADMIN_KANTOR}
            </p>
          </div>

          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
            <div className="flex items-center justify-between mb-0.5">
              <span className="font-bold text-amber-700 dark:text-amber-300">Inspector</span>
              <span className="text-[10px] font-mono text-slate-400">Pemeriksaan lapangan</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              {roleDescriptions.INSPECTOR}
            </p>
          </div>

          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
            <div className="flex items-center justify-between mb-0.5">
              <span className="font-bold text-teal-700 dark:text-teal-300">Marketing</span>
              <span className="text-[10px] font-mono text-slate-400">Klien dan Booking</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              {roleDescriptions.MARKETING}
            </p>
          </div>

          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
            <div className="flex items-center justify-between mb-0.5">
              <span className="font-bold text-rose-700 dark:text-rose-300">Pimpinan / Manager</span>
              <span className="text-[10px] font-mono text-slate-400">Pemantauan</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              {roleDescriptions.PIMPINAN}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}


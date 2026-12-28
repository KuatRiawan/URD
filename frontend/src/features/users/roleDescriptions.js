const inspector = 'Melakukan pemeriksaan lapangan, melengkapi BAP, dan mengirim LHPP ke Admin.';
const manager = 'Memantau pekerjaan, beban Inspector, dan riwayat aktivitas.';

export const roleDescriptions = {
  ADMIN_SISTEM: 'Mengelola pengguna, pengaturan, templat dokumen, dan cadangan data.',
  ADMIN_KANTOR: 'Memeriksa kelengkapan LHPP, meneruskannya ke Ahli K3, serta mengelola Suket dan distribusi dokumen.',
  MARKETING: 'Mengelola klien, Booking, unit, jadwal pemeriksaan, dan penugasan Inspector.',
  INSPECTOR: inspector,
  AHLI_K3: inspector,
  PIMPINAN: manager,
  MANAGER: manager
};

import { Link, useLocation, useNavigate } from 'react-router';
import { ArrowLeft, ShieldCheck, LockKey, FileText, Scales, ClockCounterClockwise, EnvelopeSimple } from '@phosphor-icons/react';
import { useOptionalAuth } from '../../app/providers/AuthProvider.jsx';
import { APP_COPYRIGHT } from '../../lib/constants/appMeta.js';
import { AppVersionInfo } from '../../components/ui/AppVersionInfo.jsx';
import logoUrd from '../../assets/logo-urd.png';

const SECTIONS = [
  {
    id: 'jenis-data',
    icon: FileText,
    title: '1. Jenis Data Pribadi yang Diproses',
    items: [
      'Data identitas & akun personel internal PT Upaya Riksa Daya (URD): nama lengkap, alamat email kerja, nomor telepon, peran akses, nomor SKP/kompetensi Ahli K3, dan gambar tanda tangan digital untuk pengesahan BAP/LHPP.',
      'Data kontak klien & Penanggung Jawab (PIC) pada Purchase Order (PO), lokasi unit, jadwal pemeriksaan, Berita Acara Pemeriksaan (BAP), dan Laporan Hasil Pemeriksaan dan Pengujian (LHPP).',
      'Dokumentasi foto lapangan beserta keterangan unit peralatan K3 serta rekaman log aktivitas (audit trail, alamat IP, dan X-Request-Id) guna keamanan sistem dan pembuktian layanan.'
    ]
  },
  {
    id: 'tujuan-dasar',
    icon: Scales,
    title: '2. Tujuan & Dasar Pemrosesan Data (UU No. 27 Tahun 2022)',
    items: [
      'Pelaksanaan kewajiban perjanjian jasa riksa uji K3 antara klien dan PT Upaya Riksa Daya (mulai dari penerimaan PO, penjadwalan, inspeksi lapangan, penerbitan BAP/LHPP, hingga distribusi arsip).',
      'Pemenuhan kewajiban hukum di bidang Keselamatan dan Kesehatan Kerja (K3) serta ketelusuran dokumen pemeriksaan resmi.',
      'Kepentingan sah pengendali data untuk pengamanan sistem informasi, pencegahan akses tidak sah (RBAC/audit log), dan pengingat masa berlaku pemeriksaan berkala.'
    ]
  },
  {
    id: 'pembagian-akses',
    icon: ShieldCheck,
    title: '3. Pembatasan Akses & Pengungkapan Data',
    items: [
      'Akses data pada aplikasi dibatasi secara ketat berdasarkan peran (Marketing, Admin Kantor, Inspector/Ahli K3, Pimpinan/Manager, dan Admin Sistem) melalui mekanisme otorisasi server.',
      'Berkas pribadi, tanda tangan Inspector, dan dokumen LHPP hanya dapat diakses oleh pihak berwenang; tautan Portal Klien menggunakan token unik berbatas waktu dengan cakupan terbatas pada perusahaan klien terkait.',
      'Data tidak dijual atau dibagikan untuk kepentingan pemasaran pihak ketiga. Pengiriman notifikasi melalui penyedia SMTP atau gateway WhatsApp hanya dilakukan sebatas pesan operasional bila diaktifkan.'
    ]
  },
  {
    id: 'retensi-keamanan',
    icon: ClockCounterClockwise,
    title: '4. Penyimpanan, Keamanan, dan Retensi Data',
    items: [
      'Sistem hanya menggunakan cookie sesi autentikasi esensial (HttpOnly) untuk menjaga keamanan login dan tidak menggunakan pelacak iklan pihak ketiga.',
      'Kata sandi disimpan menggunakan hashing kriptografis satu arah, dan setiap perubahan data kritikal dicatat pada jejak audit terproteksi.',
      'Permintaan penghapusan data pribadi diproses sesuai ketentuan UU PDP; namun data yang melekat pada arsip BAP, LHPP, Suket K3, atau catatan audit dapat tetap disimpan selama masa wajib retensi hukum, kontrak, dan pembuktian K3 ([PERLU KONFIRMASI LEGAL URD: penetapan durasi tahun retensi resmi]).'
    ]
  },
  {
    id: 'hak-subjek',
    icon: LockKey,
    title: '5. Hak Subjek Data Pribadi',
    items: [
      'Anda berhak meminta informasi kejelasan pemrosesan data, mengakses atau mendapatkan salinan data pribadi Anda, meminta pembaruan/perbaikan data yang tidak akurat, atau mengajukan keberatan/penarikan persetujuan pada pemrosesan yang berdasar persetujuan.',
      'Setiap permohonan hak subjek data akan diverifikasi identitasnya terlebih dahulu oleh penanggung jawab internal sebelum ditindaklanjuti sesuai tenggat waktu peraturan perundang-undangan.'
    ]
  }
];

export function PrivacyNoticePage() {
  const auth = useOptionalAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = Boolean(auth?.user);
  const backTarget = location.state?.from;

  const handleBack = () => {
    if (backTarget) {
      navigate(backTarget);
    } else if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/app/dashboard');
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#0B0D11] text-[#1D1D1F] dark:text-[#F5F5F7] flex flex-col">
      <header className="urd-glass-toolbar sticky top-0 z-20 px-4 sm:px-8 py-3 border-b border-black/[0.06] dark:border-white/[0.08] bg-white/85 dark:bg-[#151821]/85 backdrop-blur-md">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center rounded-xl bg-white p-1.5 border border-black/[0.08]">
              <img src={logoUrd} alt="Logo PT Upaya Riksa Daya" className="h-6 w-auto object-contain" />
            </span>
            <div>
              <h1 className="text-sm font-bold tracking-[-0.015em]">
                Pemberitahuan Privasi · PT Upaya Riksa Daya
              </h1>
              <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D]">
                Kepatuhan Pelindungan Data Pribadi (UU No. 27 Tahun 2022)
              </p>
            </div>
          </div>

          {isAuthenticated || backTarget ? (
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-xs font-semibold hover:bg-black/[0.03] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <ArrowLeft size={14} weight="bold" aria-hidden="true" />
              <span>Kembali</span>
            </button>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-xs font-semibold hover:bg-black/[0.03] dark:hover:bg-white/[0.06] transition-colors"
            >
              <ArrowLeft size={14} weight="bold" aria-hidden="true" />
              <span>Kembali ke Login</span>
            </Link>
          )}
        </div>
      </header>

      <main className="max-w-4xl w-full mx-auto px-4 sm:px-8 py-8 flex-1 space-y-6">
        <section className="rounded-2xl bg-white dark:bg-[#151821] border border-black/[0.06] dark:border-white/[0.08] p-6 shadow-xs space-y-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#C81E1E] dark:text-rose-400">
            <ShieldCheck size={14} weight="fill" aria-hidden="true" />
            <span>Transparansi Pemrosesan Data Pribadi</span>
          </span>
          <h2 className="text-xl sm:text-2xl font-bold tracking-[-0.022em]">
            Pemberitahuan Privasi Sistem Informasi Riksa Uji URD
          </h2>
          <p className="text-xs sm:text-sm text-[#4A4A50] dark:text-[#C7C7CC] leading-relaxed">
            PT Upaya Riksa Daya (URD) berkomitmen melindungi data pribadi personel, klien, dan pihak terkait sesuai
            Undang-Undang Republik Indonesia Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP).
          </p>
        </section>

        <div className="space-y-4">
          {SECTIONS.map((section) => {
            const Icon = section.icon;
            return (
              <section
                key={section.id}
                aria-labelledby={section.id}
                className="rounded-2xl bg-white dark:bg-[#151821] border border-black/[0.06] dark:border-white/[0.08] p-5 sm:p-6 shadow-xs space-y-3"
              >
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#C81E1E]/10 text-[#C81E1E] dark:text-rose-400">
                    <Icon size={17} weight="bold" aria-hidden="true" />
                  </span>
                  <h3 id={section.id} className="text-sm sm:text-base font-bold">
                    {section.title}
                  </h3>
                </div>
                <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-[13px] text-[#4A4A50] dark:text-[#C7C7CC] leading-relaxed">
                  {section.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>

        <section className="rounded-2xl bg-white dark:bg-[#151821] border border-black/[0.06] dark:border-white/[0.08] p-5 sm:p-6 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#C81E1E]/10 text-[#C81E1E] dark:text-rose-400">
              <EnvelopeSimple size={17} weight="bold" aria-hidden="true" />
            </span>
            <h3 className="text-sm sm:text-base font-bold">
              6. Kanal Permohonan &amp; Kontak Pejabat Pelindungan Data
            </h3>
          </div>
          <p className="text-xs sm:text-[13px] text-[#4A4A50] dark:text-[#C7C7CC] leading-relaxed">
            Untuk pertanyaan privasi, permohonan akses, atau koreksi data pribadi, silakan hubungi Pengendali Data:
          </p>
          <ul className="text-xs sm:text-[13px] text-[#1D1D1F] dark:text-[#F5F5F7] space-y-1.5">
            <li>
              <span className="text-[#6E6E73] dark:text-[#98989D]">Entitas: </span>
              <span className="font-semibold">PT Upaya Riksa Daya</span>
            </li>
            <li>
              <span className="text-[#6E6E73] dark:text-[#98989D]">Alamat Kantor Pusat: </span>
              <span className="font-medium">
                Jl. Pondasi No. 50B RT. 003 RW. 002, Kel. Kayu Putih, Kec. Pulo Gadung, Jakarta Timur 13210
              </span>
            </li>
            <li>
              <span className="text-[#6E6E73] dark:text-[#98989D]">Telepon: </span>
              <span className="font-medium">(021) 489 1409</span>
            </li>
            <li>
              <span className="text-[#6E6E73] dark:text-[#98989D]">Email Resmi: </span>
              <a
                href="mailto:urd@upayariksadaya.com"
                className="font-semibold text-[#C81E1E] dark:text-rose-400 hover:underline"
              >
                urd@upayariksadaya.com
              </a>
            </li>
            <li>
              <span className="text-[#6E6E73] dark:text-[#98989D]">Website: </span>
              <a
                href="https://upayariksadaya.com"
                target="_blank"
                rel="noreferrer"
                className="font-medium hover:underline"
              >
                upayariksadaya.com
              </a>
            </li>
          </ul>
        </section>
      </main>

      <footer className="border-t border-black/[0.06] dark:border-white/[0.08] bg-white/80 dark:bg-[#11141C] px-4 sm:px-8 py-4 text-center text-[11px] text-[#6E6E73] dark:text-[#98989D] space-x-2">
        <span>{APP_COPYRIGHT}</span>
        <span aria-hidden="true">&middot;</span>
        <span><AppVersionInfo /></span>
      </footer>
    </div>
  );
}

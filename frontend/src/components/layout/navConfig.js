import {
  Alarm,
  Article,
  Bell,
  Buildings,
  CalendarCheck,
  ClipboardText,
  ClockCounterClockwise,
  Cube,
  FileText,
  Gauge,
  Gear,
  ListChecks,
  Scroll,
  ShareNetwork,
  ShieldCheck,
  Users,
  WarningOctagon
} from '@phosphor-icons/react';

export const ROLE_ALIASES = {
  AHLI_K3: 'INSPECTOR',
  INSPECTOR: 'AHLI_K3',
  MANAGER: 'PIMPINAN',
  PIMPINAN: 'MANAGER'
};

export const PO_SUBMENUS = [
  { to: '/app/orders', label: 'Semua Booking', statusKey: '', isDefault: true },
  { to: '/app/orders?status=ORDER_BARU', label: 'Booking Baru', statusKey: 'ORDER_BARU' },
  { to: '/app/orders?status=TERJADWAL', label: 'Terjadwal', statusKey: 'TERJADWAL' },
  { to: '/app/orders?status=SEDANG_DIPERIKSA', label: 'Diperiksa', statusKey: 'SEDANG_DIPERIKSA' },
  { to: '/app/orders?status=MENUNGGU_DOKUMEN', label: 'Tunggu Dokumen', statusKey: 'MENUNGGU_DOKUMEN' },
  { to: '/app/orders?status=SELESAI', label: 'Selesai', statusKey: 'SELESAI' }
];

export const EXECUTIVE_DASHBOARD_SUBMENUS = [
  { to: '/app/dashboard?tab=overview', label: 'Ringkasan Eksekutif', isDefault: true },
  { to: '/app/dashboard?tab=orders', label: 'Pemantauan Booking & Unit' },
  { to: '/app/dashboard?tab=workload', label: 'Beban Kerja Tim K3' },
  { to: '/app/dashboard?tab=documents', label: 'Dokumen & Kepatuhan' },
  { to: '/app/dashboard?tab=activities', label: 'Jejak Aktivitas' }
];

export const SCHEDULE_SUBMENUS = [
  { to: '/app/schedule', label: 'Agenda Aktif', isDefault: true },
  { to: '/app/schedule?status=UNSCHEDULED', label: 'Belum Dijadwalkan' },
  { to: '/app/schedule?status=UNASSIGNED', label: 'Belum Ditugaskan' },
  { to: '/app/schedule?status=ASSIGNED', label: 'Sudah Ditugaskan' },
  { to: '/app/schedule?status=DONE', label: 'Selesai' },
  { to: '/app/schedule?tab=skp', label: 'Lisensi & SKP Ahli K3' }
];

export const INSPECTION_SUBMENUS = [];

export const LHPP_SUBMENUS = [
  { to: '/app/lhpp', label: 'Daftar LHPP', isDefault: true },
  { to: '/app/lhpp?view=monitoring', label: 'Pemantauan LHPP' },
  { to: '/app/lhpp?status=MENUNGGU_REVIEW_ADMIN', label: 'Menunggu Pemeriksaan Admin' },
  { to: '/app/lhpp?status=REVISI_INSPECTOR', label: 'Revisi Inspector' },
  { to: '/app/lhpp?status=MENUNGGU_PENGESAHAN_AK3', label: 'Menunggu Pengesahan Ahli K3' },
  { to: '/app/lhpp?status=MENUNGGU_DISTRIBUSI_ADMIN', label: 'Menunggu Distribusi Admin' },
  { to: '/app/lhpp?status=SELESAI_DISTRIBUSI', label: 'Distribusi Selesai' }
];

export const LHPP_MONITORING_SUBMENUS = [
  { to: '/app/lhpp-monitoring', label: 'Semua LHPP', isDefault: true },
  { to: '/app/lhpp-monitoring?status=DRAF', label: 'Draf' },
  { to: '/app/lhpp-monitoring?status=REVISI_INSPECTOR', label: 'Revisi Inspector' },
  { to: '/app/lhpp-monitoring?status=MENUNGGU_REVIEW_ADMIN', label: 'Pemeriksaan Admin' },
  { to: '/app/lhpp-monitoring?status=MENUNGGU_PENGESAHAN_AK3', label: 'Pengesahan Ahli K3' },
  { to: '/app/lhpp-monitoring?status=MENUNGGU_DISTRIBUSI_ADMIN', label: 'Menunggu Distribusi' }
];

export const CERTIFICATE_MONITORING_SUBMENUS = [
  { to: '/app/certificate-monitoring', label: 'Semua Sertifikat', isDefault: true },
  { to: '/app/certificate-monitoring?status=BERKAS_DISIAPKAN', label: 'Berkas Disiapkan' },
  { to: '/app/certificate-monitoring?status=DIAJUKAN', label: 'Diajukan' },
  { to: '/app/certificate-monitoring?status=DALAM_PROSES', label: 'Diproses Disnaker' },
  { to: '/app/certificate-monitoring?status=PERLU_PERBAIKAN', label: 'Perlu Perbaikan' },
  { to: '/app/certificate-monitoring?status=TERBIT', label: 'Sertifikat Terbit' }
];

export const BAP_SUBMENUS = [
  { to: '/app/bap', label: 'Semua BAP', isDefault: true },
  { to: '/app/bap?status=DRAF', label: 'Draf BAP' },
  { to: '/app/bap?status=FINAL', label: 'BAP Final' }
];

export const DISTRIBUTION_SUBMENUS = [
  { to: '/app/distributions', label: 'Semua Distribusi', isDefault: true },
  { to: '/app/distributions?status=SIAP_DIKIRIM', label: 'Siap Dikirim', aliases: ['menunggu_pengiriman'] },
  { to: '/app/distributions?status=DIKIRIM', label: 'Dalam Pengiriman' },
  { to: '/app/distributions?status=DITERIMA', label: 'Diterima' }
];

export const SUKET_SUBMENUS = [
  { to: '/app/suket?view=register', label: 'Belum Dicatat' },
  { to: '/app/suket', label: 'Registri Suket K3', isDefault: true },
  { to: '/app/suket?view=monitoring', label: 'Pemantauan Sertifikat' },
  { to: '/app/suket?status=BERKAS_DISIAPKAN', label: 'Proses Berkas' },
  { to: '/app/suket?status=DIAJUKAN', label: 'Di Disnaker' },
  { to: '/app/suket?status=TERBIT', label: 'Suket Terbit' },
  { to: '/app/suket?status=EXPIRING_SOON', label: 'Segera Habis' }
];

export const ISSUE_SUBMENUS = [
  { to: '/app/issues', label: 'Semua Kendala', isDefault: true },
  { to: '/app/issues?tab=ACTION_NEEDED', label: 'Perlu Tindak Lanjut' },
  { to: '/app/issues?tab=HIGH_PRIORITY', label: 'Prioritas Tinggi' },
  { to: '/app/issues?tab=RESOLVED', label: 'Selesai' }
];

export const USERS_SUBMENUS = [
  { to: '/app/users?tab=users', label: 'Daftar Akun Pengguna', isDefault: true },
  { to: '/app/users?tab=rbac_matrix', label: 'Matriks Peran & Hak Akses', aliases: ['rbac'] },
  { to: '/app/users?tab=competencies', label: 'Kredensial Ahli K3 & SKP', aliases: ['competency'] }
];

export const AUDIT_SUBMENUS = [
  { to: '/app/audit-logs', label: 'Semua Aktivitas', isDefault: true },
  { to: '/app/audit-logs?category=AUTH', label: 'Autentikasi & Akun' },
  { to: '/app/audit-logs?category=ORDER', label: 'Booking & Pemeriksaan' },
  { to: '/app/audit-logs?category=INSP', label: 'Inspeksi & QC' },
  { to: '/app/audit-logs?category=LHPP', label: 'LHPP & Suket K3' },
  { to: '/app/audit-logs?category=SYSTEM', label: 'Konfigurasi & Master' }
];

export const REMINDER_SUBMENUS = [
  { to: '/app/reminders?tab=expiring', label: 'Jatuh Tempo Suket', isDefault: true },
  { to: '/app/reminders?tab=log', label: 'Pengiriman Klien' },
  { to: '/app/reminders?tab=missing', label: 'Tanpa Tanggal Berlaku' },
  { to: '/app/reminders?tab=skp', label: 'SKP Ahli K3' },
  { to: '/app/reminders?tab=all', label: 'Semua Data' }
];

const ROLE_TAB_TITLES = {
  ADMIN_SISTEM: 'Konfigurasi Sistem PJK3',
  AHLI_K3: 'Kredensial Ahli K3',
  INSPECTOR: 'Kredensial Ahli K3',
  ADMIN_KANTOR: 'Operasional Kantor',
  PIMPINAN: 'Kebijakan & Persetujuan',
  MANAGER: 'Kebijakan & Persetujuan',
  MARKETING: 'Kewenangan Komersial'
};

export const SYSTEM_CONFIG_SUBMENUS = [
  {
    to: '/app/settings?tab=role_specific&subtab=company_profile',
    label: 'Profil Lembaga PJK3',
    aliases: ['company', 'company_profile', 'role_specific'],
    isDefault: true
  },
  {
    to: '/app/settings?tab=role_specific&subtab=equipment_master',
    label: 'Katalog Klasifikasi Alat',
    aliases: ['equipment', 'equipment_master']
  },
  {
    to: '/app/settings?tab=role_specific&subtab=lhpp_templates',
    label: 'Template Dokumen LHPP',
    aliases: ['lhpp', 'lhpp_templates']
  },
  {
    to: '/app/settings?tab=role_specific&subtab=numbering',
    label: 'Format Nomor Dokumen',
    aliases: ['numbering']
  },
  {
    to: '/app/settings?tab=role_specific&subtab=gateways',
    label: 'Integrasi WhatsApp & Email',
    aliases: ['gateways']
  },
  {
    to: '/app/settings?tab=role_specific&subtab=reminders',
    label: 'Template Pengingat',
    aliases: ['reminders']
  },
  {
    to: '/app/settings?tab=role_specific&subtab=backups',
    label: 'Cadangan Basis Data',
    aliases: ['backups']
  },
  {
    to: '/app/settings?tab=role_specific&subtab=system_info',
    label: 'Integritas Sistem',
    aliases: ['system', 'system_info']
  }
];

export function getSettingsSubmenus(role) {
  const isAdmin = role === 'ADMIN_SISTEM';
  const hasRoleSpecificSettings = ['ADMIN_SISTEM', 'AHLI_K3', 'INSPECTOR'].includes(role);

  const items = [
    { to: '/app/settings?tab=profile', label: 'Profil', isDefault: !isAdmin, aliases: ['signature'] },
    { to: '/app/settings?tab=security', label: 'Kata Sandi' },
    { to: '/app/settings?tab=id_card', label: 'ID Card' }
  ];

  if (hasRoleSpecificSettings) {
    const roleConfigItem = {
      to: '/app/settings?tab=role_specific',
      label: ROLE_TAB_TITLES[role] || 'Konfigurasi Peran',
      isDefault: isAdmin
    };
    if (isAdmin) {
      roleConfigItem.submenus = SYSTEM_CONFIG_SUBMENUS;
    }
    items.push(roleConfigItem);
  }

  return items;
}

/**
 * Menempelkan submenu navigasi pada item sidebar agar seluruh sub-halaman
 * (tab yang dulu tampil di dalam halaman) dapat diakses dari sidebar.
 */
export function attachSubmenus(item, role) {
  const byPath = {
    '/app/dashboard': ['PIMPINAN', 'MANAGER'].includes(role) ? EXECUTIVE_DASHBOARD_SUBMENUS : null,
    '/app/orders': PO_SUBMENUS,
    '/app/schedule': SCHEDULE_SUBMENUS.filter(submenu =>
      (!submenu.to.includes('tab=skp') || role === 'ADMIN_SISTEM') &&
      (!['AHLI_K3', 'INSPECTOR'].includes(role) || submenu.isDefault)
    ),
    '/app/lhpp': LHPP_SUBMENUS,
    '/app/lhpp-monitoring': LHPP_MONITORING_SUBMENUS,
    '/app/bap': BAP_SUBMENUS,
    '/app/distributions': DISTRIBUTION_SUBMENUS,
    '/app/suket': ['ADMIN_KANTOR', 'ADMIN_SISTEM'].includes(role)
      ? SUKET_SUBMENUS
      : SUKET_SUBMENUS.filter((submenu) => !submenu.to.includes('view=register')),
    '/app/certificate-monitoring': CERTIFICATE_MONITORING_SUBMENUS,
    '/app/reminders':
      role === 'MARKETING'
        ? REMINDER_SUBMENUS.filter((s) => !s.to.includes('tab=skp'))
        : REMINDER_SUBMENUS,
    '/app/issues': ISSUE_SUBMENUS,
    '/app/users': USERS_SUBMENUS,
    '/app/audit-logs': AUDIT_SUBMENUS,
    '/app/settings': getSettingsSubmenus(role)
  };

  const submenus = byPath[item.to];
  if (submenus?.length === 1 && submenus[0].to === item.to) return item;
  return submenus ? { ...item, submenus } : item;
}

/**
 * Menentukan submenu sidebar yang sedang aktif berdasarkan path dan query-nya.
 * Submenu dengan query paling spesifik menang atas submenu tanpa query.
 * Bila halaman dibuka tanpa parameter sub-halaman, submenu bertanda `isDefault`
 * (sub-halaman yang otomatis tampil) yang disorot agar navigasi tidak buta.
 */
export function resolveActiveSubmenu(submenus = [], location) {
  const current = new URLSearchParams(location.search);
  const rawTab = (current.get('tab') || '').toLowerCase();
  const rawSubtab = (current.get('subtab') || '').toLowerCase();
  const rawStatus = (current.get('status') || '').toLowerCase();
  const isPersonalSettingsTab =
    location.pathname === '/app/settings' && ['profile', 'signature', 'security', 'appearance', 'id_card'].includes(rawTab);

  let bestTo = null;
  let bestScore = -1;

  for (const sub of submenus) {
    if (!sub?.to || sub.header) continue;

    if (Array.isArray(sub.submenus) && sub.submenus.length > 0 && !isPersonalSettingsTab) {
      const nestedMatch = resolveActiveSubmenu(sub.submenus, location);
      if (nestedMatch && 1 > bestScore) {
        bestScore = 1;
        bestTo = sub.to;
      }
    }

    const [pathname, search = ''] = sub.to.split('?');
    if (location.pathname !== pathname) continue;

    const params = new URLSearchParams(search);
    let matched = true;
    for (const [key, value] of params.entries()) {
      if ((current.get(key) || '').toLowerCase() !== value.toLowerCase()) {
        matched = false;
        break;
      }
    }

    let score = matched ? [...params.keys()].length : -1;

    if (!matched && Array.isArray(sub.aliases)) {
      const candidate = rawSubtab || (isPersonalSettingsTab ? '' : rawTab) || rawStatus;
      if (candidate && sub.aliases.includes(candidate)) {
        matched = true;
        score = Math.max([...params.keys()].length, 1);
      }
    }

    if (!matched) continue;

    if (score > bestScore) {
      bestScore = score;
      bestTo = sub.to;
    }
  }

  if (!bestTo && !isPersonalSettingsTab) {
    const fallback = submenus.find(
      (sub) => sub?.isDefault && sub.to && sub.to.split('?')[0] === location.pathname
    );
    bestTo = fallback?.to ?? null;
  }

  return bestTo;
}

export const NAV_ITEMS = [
  {
    to: '/app/dashboard',
    group: 'Utama',
    label: 'Dasbor Operasional',
    icon: Gauge,
    roles: ['ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR', 'INSPECTOR', 'AHLI_K3', 'PIMPINAN', 'MANAGER']
  },
  {
    to: '/app/orders',
    group: 'Operasional',
    label: 'Booking',
    icon: ClipboardText,
    submenus: PO_SUBMENUS,
    roles: ['ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR', 'INSPECTOR', 'AHLI_K3', 'PIMPINAN', 'MANAGER']
  },
  {
    to: '/app/clients',
    group: 'Operasional',
    label: 'Data Klien',
    icon: Buildings,
    roles: ['ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR', 'PIMPINAN', 'MANAGER']
  },
  {
    to: '/app/objects',
    group: 'Operasional',
    label: 'Objek Uji K3',
    icon: Cube,
    roles: ['ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR', 'INSPECTOR', 'AHLI_K3', 'PIMPINAN', 'MANAGER']
  },
  {
    to: '/app/schedule',
    group: 'Operasional',
    label: 'Jadwal & Penugasan',
    icon: CalendarCheck,
    roles: ['ADMIN_SISTEM', 'ADMIN_KANTOR', 'INSPECTOR', 'AHLI_K3', 'PIMPINAN', 'MANAGER']
  },
  {
    to: '/app/lhpp',
    group: 'Dokumen & Sertifikasi',
    label: 'Dokumen LHPP',
    icon: Scroll,
    roles: ['ADMIN_SISTEM', 'ADMIN_KANTOR', 'INSPECTOR', 'AHLI_K3', 'PIMPINAN', 'MANAGER']
  },
  {
    to: '/app/bap',
    group: 'Dokumen & Sertifikasi',
    label: 'Berita Acara (BAP)',
    icon: ClipboardText,
    roles: ['ADMIN_SISTEM', 'ADMIN_KANTOR', 'INSPECTOR', 'AHLI_K3', 'PIMPINAN', 'MANAGER']
  },
  {
    to: '/app/distributions',
    group: 'Dokumen & Sertifikasi',
    label: 'Distribusi Dokumen',
    icon: ShareNetwork,
    roles: ['ADMIN_SISTEM', 'ADMIN_KANTOR', 'PIMPINAN', 'MANAGER']
  },
  {
    to: '/app/history',
    group: 'Dokumen & Sertifikasi',
    label: 'Riwayat Pengujian',
    icon: ClockCounterClockwise,
    roles: ['ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR', 'INSPECTOR', 'AHLI_K3', 'PIMPINAN', 'MANAGER']
  },
  {
    to: '/app/suket',
    group: 'Dokumen & Sertifikasi',
    label: 'Registri Suket K3',
    icon: ShieldCheck,
    roles: ['ADMIN_SISTEM', 'ADMIN_KANTOR', 'PIMPINAN', 'MANAGER']
  },
  {
    to: '/app/reminders',
    group: 'Pemantauan',
    label: 'Pengingat Perpanjangan',
    icon: Alarm,
    roles: ['ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR', 'PIMPINAN', 'MANAGER']
  },
  {
    to: '/app/issues',
    group: 'Pemantauan',
    label: 'Kendala Operasional',
    icon: WarningOctagon,
    roles: ['ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR', 'PIMPINAN', 'MANAGER']
  },
  {
    to: '/app/users',
    group: 'Administrasi',
    label: 'Manajemen Pengguna',
    icon: Users,
    roles: ['ADMIN_SISTEM']
  },
  {
    to: '/app/audit-logs',
    group: 'Administrasi',
    label: 'Log Audit',
    icon: Article,
    roles: ['ADMIN_SISTEM', 'PIMPINAN', 'MANAGER']
  },
  {
    to: '/app/settings',
    group: 'Pengaturan',
    label: 'Pengaturan Akun',
    icon: Gear,
    roles: ['ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR', 'INSPECTOR', 'AHLI_K3', 'PIMPINAN', 'MANAGER']
  }
];

function buildNav(role) {
  if (!role) return [];

  // 1. Menu khusus Inspector / Ahli K3: Fokus alur riksa uji lapangan, agenda, dan pelaporan
  if (['AHLI_K3', 'INSPECTOR'].includes(role)) {
    return [
      {
        to: '/app/dashboard',
        group: 'Tugas Utama',
        label: 'Tugas Saya',
        icon: Gauge
      },
      {
        to: '/app/bap',
        group: 'Tugas Utama',
        label: 'Berita Acara (BAP)',
        icon: ClipboardText
      },
      {
        to: '/app/schedule',
        group: 'Pelaksanaan Lapangan',
        label: 'Jadwal & Agenda',
        icon: CalendarCheck
      },
      {
        to: '/app/orders',
        group: 'Pelaksanaan Lapangan',
        label: 'Booking',
        icon: ClipboardText,
        submenus: PO_SUBMENUS
      },
      {
        to: '/app/objects',
        group: 'Pelaksanaan Lapangan',
        label: 'Objek Uji K3',
        icon: Cube
      },
      {
        to: '/app/issues',
        group: 'Pelaksanaan Lapangan',
        label: 'Kendala Lapangan',
        icon: WarningOctagon
      },
      {
        to: '/app/lhpp',
        group: 'Dokumen Teknis',
        label: 'Dokumen LHPP',
        icon: Scroll
      },
      {
        to: '/app/certificate-monitoring',
        group: 'Dokumen Teknis',
        label: 'Pemantauan Sertifikat',
        icon: ShieldCheck
      },
      {
        to: '/app/history',
        group: 'Dokumen Teknis',
        label: 'Riwayat Pekerjaan',
        icon: ClockCounterClockwise
      },
      {
        to: '/app/settings',
        group: 'Akun',
        label: 'Akun & SKP',
        icon: Gear
      }
    ];
  }

  // 2. Menu khusus Pimpinan / Manager: Monitoring Eksekutif Read-Only
  if (['PIMPINAN', 'MANAGER'].includes(role)) {
    return [
      {
        to: '/app/dashboard',
        group: 'Pemantauan Lapangan',
        label: 'Dasbor Lapangan',
        icon: Gauge
      },
      {
        to: '/app/orders',
        group: 'Pemantauan Operasional',
        label: 'Booking',
        icon: ClipboardText,
        submenus: PO_SUBMENUS
      },
      {
        to: '/app/schedule',
        group: 'Pemantauan Operasional',
        label: 'Jadwal Tim',
        icon: CalendarCheck
      },
      {
        to: '/app/issues',
        group: 'Pemantauan Operasional',
        label: 'Kendala Operasional',
        icon: WarningOctagon
      },
      {
        to: '/app/objects',
        group: 'Pemantauan Operasional',
        label: 'Objek Uji K3',
        icon: Cube
      },
      {
        to: '/app/clients',
        group: 'Pemantauan Operasional',
        label: 'Data Klien',
        icon: Buildings
      },
      {
        to: '/app/lhpp',
        group: 'Dokumen & Kepatuhan',
        label: 'Dokumen LHPP',
        icon: Scroll
      },
      {
        to: '/app/bap',
        group: 'Dokumen & Kepatuhan',
        label: 'Berita Acara (BAP)',
        icon: ClipboardText
      },
      {
        to: '/app/suket',
        group: 'Dokumen & Kepatuhan',
        label: 'Registri Suket K3',
        icon: ShieldCheck
      },
      {
        to: '/app/reminders',
        group: 'Dokumen & Kepatuhan',
        label: 'Pengingat Masa Berlaku',
        icon: Alarm
      },
      {
        to: '/app/distributions',
        group: 'Dokumen & Kepatuhan',
        label: 'Distribusi Dokumen',
        icon: ShareNetwork
      },
      {
        to: '/app/history',
        group: 'Dokumen & Kepatuhan',
        label: 'Riwayat Pengujian',
        icon: ClockCounterClockwise
      },
      {
        to: '/app/audit-logs',
        group: 'Jejak Audit',
        label: 'Log Audit Operasional',
        icon: Article
      },
      {
        to: '/app/settings',
        group: 'Akun',
        label: 'Pengaturan Akun',
        icon: Gear
      }
    ];
  }

  // 3. Menu Komersial (Marketing): CRM, PO Multi-Unit, Client Relationship, Repeat Order Suket
  if (role === 'MARKETING') {
    return [
      {
        to: '/app/dashboard',
        group: 'Utama',
        label: 'Dasbor Komersial',
        icon: Gauge
      },
      {
        to: '/app/orders',
        group: 'Komersial & Klien',
        label: 'Booking',
        icon: ClipboardText,
        submenus: PO_SUBMENUS
      },
      {
        to: '/app/schedule',
        group: 'Komersial & Klien',
        label: 'Jadwal Pemeriksaan',
        icon: CalendarCheck
      },
      {
        to: '/app/clients',
        group: 'Komersial & Klien',
        label: 'Data Klien & PIC',
        icon: Buildings
      },
      {
        to: '/app/objects',
        group: 'Komersial & Klien',
        label: 'Objek Uji K3',
        icon: Cube
      },
      {
        to: '/app/reminders',
        group: 'Peluang & Layanan',
        label: 'Pengingat Suket Klien',
        icon: Alarm
      },
      {
        to: '/app/lhpp-monitoring',
        group: 'Peluang & Layanan',
        label: 'Pemantauan LHPP',
        icon: Scroll
      },
      {
        to: '/app/certificate-monitoring',
        group: 'Peluang & Layanan',
        label: 'Pemantauan Sertifikat',
        icon: ShieldCheck
      },
      {
        to: '/app/history',
        group: 'Peluang & Layanan',
        label: 'Riwayat Pengujian Klien',
        icon: ClockCounterClockwise
      },
      {
        to: '/app/issues',
        group: 'Peluang & Layanan',
        label: 'Kendala Operasional',
        icon: WarningOctagon
      },
      {
        to: '/app/settings',
        group: 'Akun',
        label: 'Pengaturan Akun',
        icon: Gear
      }
    ];
  }

  // 4. Menu Operasional Kantor (Admin Kantor): Jantung operasional, jadwal, penugasan SKP, QC, registri Suket, BAST
  if (role === 'ADMIN_KANTOR') {
    return [
      {
        to: '/app/dashboard',
        group: 'Utama',
        label: 'Dasbor Operasional',
        icon: Gauge
      },
      {
        to: '/app/orders',
        group: 'Operasional & Jadwal',
        label: 'Booking',
        icon: ClipboardText,
        submenus: PO_SUBMENUS
      },
      {
        to: '/app/schedule',
        group: 'Operasional & Jadwal',
        label: 'Jadwal Tim',
        icon: CalendarCheck
      },
      {
        to: '/app/objects',
        group: 'Operasional & Jadwal',
        label: 'Objek Uji K3',
        icon: Cube
      },
      {
        to: '/app/clients',
        group: 'Operasional & Jadwal',
        label: 'Data Klien',
        icon: Buildings
      },
      {
        to: '/app/issues',
        group: 'Operasional & Jadwal',
        label: 'Kendala Lapangan',
        icon: WarningOctagon
      },
      {
        to: '/app/lhpp',
        group: 'QC & Penerbitan Dokumen',
        label: 'Dokumen LHPP (QC)',
        icon: Scroll
      },
      {
        to: '/app/bap',
        group: 'QC & Penerbitan Dokumen',
        label: 'Berita Acara (BAP)',
        icon: ClipboardText
      },
      {
        to: '/app/suket',
        group: 'QC & Penerbitan Dokumen',
        label: 'Registri Suket Disnaker',
        icon: ShieldCheck
      },
      {
        to: '/app/distributions',
        group: 'QC & Penerbitan Dokumen',
        label: 'Distribusi & BAST',
        icon: ShareNetwork
      },
      {
        to: '/app/history',
        group: 'QC & Penerbitan Dokumen',
        label: 'Riwayat Pengujian',
        icon: ClockCounterClockwise
      },
      {
        to: '/app/reminders',
        group: 'QC & Penerbitan Dokumen',
        label: 'Pengingat Perpanjangan',
        icon: Alarm
      },
      {
        to: '/app/settings',
        group: 'Akun',
        label: 'Pengaturan Akun',
        icon: Gear
      }
    ];
  }

  // 5. Admin Sistem: Navigasi lengkap untuk semua modul sistem
  if (role === 'ADMIN_SISTEM') {
    return [
      {
        to: '/app/dashboard',
        group: 'Utama',
        label: 'Dasbor Sistem',
        icon: Gauge
      },
      {
        to: '/app/users',
        group: 'Administrasi Sistem',
        label: 'Manajemen Pengguna',
        icon: Users
      },
      {
        to: '/app/audit-logs',
        group: 'Administrasi Sistem',
        label: 'Log Audit Lengkap',
        icon: Article
      },
      {
        to: '/app/orders',
        group: 'Operasional Lapangan',
        label: 'Booking',
        icon: ClipboardText,
        submenus: PO_SUBMENUS
      },
      {
        to: '/app/schedule',
        group: 'Operasional Lapangan',
        label: 'Jadwal & Penugasan',
        icon: CalendarCheck
      },
      {
        to: '/app/objects',
        group: 'Operasional Lapangan',
        label: 'Objek Uji K3',
        icon: Cube
      },
      {
        to: '/app/clients',
        group: 'Operasional Lapangan',
        label: 'Data Klien',
        icon: Buildings
      },
      {
        to: '/app/lhpp',
        group: 'Dokumen & Sertifikasi',
        label: 'Dokumen LHPP',
        icon: Scroll
      },
      {
        to: '/app/bap',
        group: 'Dokumen & Sertifikasi',
        label: 'Berita Acara (BAP)',
        icon: ClipboardText
      },
      {
        to: '/app/distributions',
        group: 'Dokumen & Sertifikasi',
        label: 'Distribusi & BAST',
        icon: ShareNetwork
      },
      {
        to: '/app/suket',
        group: 'Dokumen & Sertifikasi',
        label: 'Registri Suket K3',
        icon: ShieldCheck
      },
      {
        to: '/app/history',
        group: 'Dokumen & Sertifikasi',
        label: 'Riwayat Pengujian',
        icon: ClockCounterClockwise
      },
      {
        to: '/app/reminders',
        group: 'Pemantauan & Pengaturan',
        label: 'Pengingat Perpanjangan',
        icon: Alarm
      },
      {
        to: '/app/issues',
        group: 'Pemantauan & Pengaturan',
        label: 'Kendala Operasional',
        icon: WarningOctagon
      },
      {
        to: '/app/settings',
        group: 'Pemantauan & Pengaturan',
        label: 'Pengaturan Sistem',
        icon: Gear
      }
    ];
  }

  // Fallback default berdasarkan roles di NAV_ITEMS
  return NAV_ITEMS.filter((item) => {
    const alias = ROLE_ALIASES[role];
    return item.roles.includes(role) || (alias && item.roles.includes(alias));
  });
}

export function getVisibleNav(role) {
  return buildNav(role).map((item) => attachSubmenus(item, role));
}

/**
 * Konfigurasi navigasi mobile adaptif per peran:
 * Menyediakan 4 item navigasi primer untuk bottom bar,
 * serta menu sekunder yang dikelompokkan secara terstruktur untuk lembar "Lainnya".
 */
export function getMobileNavConfig(role) {
  if (['AHLI_K3', 'INSPECTOR'].includes(role)) {
    return {
      primary: [
        { to: '/app/dashboard', label: 'Tugas', icon: Gauge },
        { to: '/app/bap', label: 'BAP', icon: ClipboardText },
        { to: '/app/lhpp', label: 'LHPP', icon: Scroll },
        { to: '/app/schedule', label: 'Jadwal', icon: CalendarCheck }
      ],
      moreGroups: [
        {
          title: 'Pelaksanaan Lapangan',
          items: [
            { to: '/app/orders', label: 'Booking', icon: ClipboardText, submenus: PO_SUBMENUS },
            { to: '/app/objects', label: 'Objek Uji K3', icon: Cube },
            { to: '/app/issues', label: 'Kendala Lapangan', icon: WarningOctagon }
          ]
        },
        {
          title: 'Dokumen & Riwayat',
          items: [
            { to: '/app/history', label: 'Riwayat Pekerjaan', icon: ClockCounterClockwise },
            { to: '/app/certificate-monitoring', label: 'Pemantauan Sertifikat', icon: ShieldCheck }
          ]
        },
        {
          title: 'Akun & Notifikasi',
          items: [
            { to: '/app/notifications', label: 'Notifikasi', icon: Bell },
            { to: '/app/settings', label: 'Akun & SKP', icon: Gear }
          ]
        }
      ]
    };
  }

  if (['PIMPINAN', 'MANAGER'].includes(role)) {
    return {
      primary: [
        { to: '/app/dashboard', label: 'Dasbor', icon: Gauge },
        { to: '/app/lhpp', label: 'LHPP', icon: Scroll },
        { to: '/app/orders', label: 'Booking', icon: ClipboardText },
        { to: '/app/schedule', label: 'Jadwal', icon: CalendarCheck }
      ],
      moreGroups: [
        {
          title: 'Pemantauan Operasional',
          items: [
            { to: '/app/objects', label: 'Objek Uji K3', icon: Cube },
            { to: '/app/clients', label: 'Data Klien', icon: Buildings },
            { to: '/app/issues', label: 'Kendala Operasional', icon: WarningOctagon }
          ]
        },
        {
          title: 'Dokumen & Kepatuhan',
          items: [
            { to: '/app/bap', label: 'Berita Acara (BAP)', icon: ClipboardText },
            { to: '/app/suket', label: 'Registri Suket K3', icon: ShieldCheck },
            { to: '/app/reminders', label: 'Pengingat Masa Berlaku', icon: Alarm },
            { to: '/app/distributions', label: 'Distribusi Dokumen', icon: ShareNetwork },
            { to: '/app/history', label: 'Riwayat Pengujian', icon: ClockCounterClockwise }
          ]
        },
        {
          title: 'Pengawasan & Akun',
          items: [
            { to: '/app/audit-logs', label: 'Log Audit Operasional', icon: Article },
            { to: '/app/notifications', label: 'Notifikasi', icon: Bell },
            { to: '/app/settings', label: 'Pengaturan Akun', icon: Gear }
          ]
        }
      ]
    };
  }

  if (['ADMIN_SISTEM'].includes(role)) {
    return {
      primary: [
        { to: '/app/dashboard', label: 'Dasbor', icon: Gauge },
        { to: '/app/users', label: 'Pengguna', icon: Users },
        { to: '/app/orders', label: 'Booking', icon: ClipboardText },
        { to: '/app/lhpp', label: 'LHPP', icon: Scroll }
      ],
      moreGroups: [
        {
          title: 'Master Data & Klien',
          items: [
            { to: '/app/clients', label: 'Data Klien', icon: Buildings },
            { to: '/app/objects', label: 'Objek Uji K3', icon: Cube },
            { to: '/app/settings?tab=role_specific&subtab=equipment_master', label: 'Katalog Klasifikasi Alat', icon: ListChecks }
          ]
        },
        {
          title: 'Operasional Lapangan',
          items: [
            { to: '/app/schedule', label: 'Jadwal & Penugasan', icon: CalendarCheck }
          ]
        },
        {
          title: 'Dokumen & Distribusi',
          items: [
            { to: '/app/bap', label: 'Berita Acara (BAP)', icon: ClipboardText },
            { to: '/app/distributions', label: 'Distribusi Dokumen', icon: ShareNetwork },
            { to: '/app/history', label: 'Riwayat Pengujian', icon: ClockCounterClockwise }
          ]
        },
        {
          title: 'Kepatuhan & Pengaturan',
          items: [
            { to: '/app/audit-logs', label: 'Log Audit Lengkap', icon: Article },
            { to: '/app/suket', label: 'Registri Suket K3', icon: ShieldCheck },
            { to: '/app/reminders', label: 'Pengingat Perpanjangan', icon: Alarm },
            { to: '/app/issues', label: 'Kendala Operasional', icon: WarningOctagon },
            { to: '/app/notifications', label: 'Notifikasi', icon: Bell },
            { to: '/app/settings', label: 'Pengaturan Sistem', icon: Gear }
          ]
        }
      ]
    };
  }

  if (role === 'MARKETING') {
    return {
      primary: [
        { to: '/app/dashboard', label: 'Dasbor', icon: Gauge },
        { to: '/app/orders', label: 'Booking', icon: ClipboardText },
        { to: '/app/schedule', label: 'Jadwal', icon: CalendarCheck },
        { to: '/app/clients', label: 'Klien', icon: Buildings },
      ],
      moreGroups: [
        {
          title: 'Komersial & Objek Uji',
          items: [
            { to: '/app/objects', label: 'Basis Objek Uji K3', icon: Cube },
            { to: '/app/history', label: 'Riwayat Pengujian Klien', icon: ClockCounterClockwise }
          ]
        },
        {
          title: 'Layanan & Pemantauan',
          items: [
            { to: '/app/reminders', label: 'Pengingat Suket Klien', icon: Alarm },
            { to: '/app/lhpp-monitoring', label: 'Pemantauan LHPP', icon: Scroll },
            { to: '/app/certificate-monitoring', label: 'Pemantauan Sertifikat', icon: ShieldCheck },
            { to: '/app/issues', label: 'Kendala Operasional', icon: WarningOctagon }
          ]
        },
        {
          title: 'Akun & Notifikasi',
          items: [
            { to: '/app/notifications', label: 'Notifikasi', icon: Bell },
            { to: '/app/settings', label: 'Pengaturan Akun', icon: Gear }
          ]
        }
      ]
    };
  }

  if (role === 'ADMIN_KANTOR') {
    return {
      primary: [
        { to: '/app/dashboard', label: 'Dasbor', icon: Gauge },
        { to: '/app/lhpp', label: 'LHPP', icon: Scroll },
        { to: '/app/distributions', label: 'Distribusi', icon: ShareNetwork },
        { to: '/app/orders', label: 'Booking', icon: ClipboardText }
      ],
      moreGroups: [
        {
          title: 'Penerbitan Dokumen & BAST',
          items: [
            { to: '/app/bap', label: 'Berita Acara (BAP)', icon: ClipboardText },
            { to: '/app/suket', label: 'Registri Suket Disnaker', icon: ShieldCheck },
            { to: '/app/history', label: 'Riwayat Pengujian', icon: ClockCounterClockwise }
          ]
        },
        {
          title: 'Operasional & Master Data',
          items: [
            { to: '/app/schedule', label: 'Jadwal Tim', icon: CalendarCheck },
            { to: '/app/objects', label: 'Objek Uji K3', icon: Cube },
            { to: '/app/clients', label: 'Data Klien', icon: Buildings },
            { to: '/app/issues', label: 'Kendala Lapangan', icon: WarningOctagon },
            { to: '/app/reminders', label: 'Pengingat Perpanjangan', icon: Alarm }
          ]
        },
        {
          title: 'Akun & Notifikasi',
          items: [
            { to: '/app/notifications', label: 'Notifikasi', icon: Bell },
            { to: '/app/settings', label: 'Pengaturan Akun', icon: Gear }
          ]
        }
      ]
    };
  }

  // Fallback default
  return {
    primary: [
      { to: '/app/dashboard', label: 'Dasbor', icon: Gauge },
      { to: '/app/orders', label: 'Booking', icon: ClipboardText },
      { to: '/app/schedule', label: 'Jadwal', icon: CalendarCheck },
      { to: '/app/lhpp', label: 'LHPP', icon: Scroll }
    ],
    moreGroups: [
      {
        title: 'Operasional & Data Klien',
        items: [
          { to: '/app/clients', label: 'Data Klien', icon: Buildings },
          { to: '/app/objects', label: 'Objek Uji K3', icon: Cube }
        ]
      },
      {
        title: 'Dokumen & Distribusi',
        items: [
          { to: '/app/bap', label: 'Berita Acara (BAP)', icon: ClipboardText },
          { to: '/app/distributions', label: 'Distribusi Dokumen', icon: ShareNetwork },
          { to: '/app/history', label: 'Riwayat Pengujian', icon: ClockCounterClockwise }
        ]
      },
      {
        title: 'Pemantauan & Kepatuhan',
        items: [
          { to: '/app/issues', label: 'Kendala Operasional', icon: WarningOctagon },
          { to: '/app/suket', label: 'Registri Suket K3', icon: ShieldCheck },
          { to: '/app/reminders', label: 'Pengingat Perpanjangan', icon: Alarm }
        ]
      },
      {
        title: 'Akun & Notifikasi',
        items: [
          { to: '/app/notifications', label: 'Notifikasi', icon: Bell },
          { to: '/app/settings', label: 'Pengaturan Akun', icon: Gear }
        ]
      }
    ]
  };
}

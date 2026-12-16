// Konfigurasi struktur tabel resmi LHPP (BAB II - BAB V & BAB VIII) per jenis peralatan K3
// PT Upaya Riksa Daya (URD) berdasarkan inventaris dokumen resmi di docs/.

export const LHPP_DOC_CATEGORY_GROUPS = [
  {
    code: 'FOTO_UNIT',
    key: '8.1 Foto Unit',
    label: '8.1 Foto Unit (Tampak Depan / Samping / Keseluruhan)',
    defaultSlots: ['Tampak depan unit', 'Tampak samping unit']
  },
  {
    code: 'FOTO_VISUAL',
    key: '8.2 Foto Pemeriksaan Visual',
    label: '8.2 Foto Pemeriksaan Visual (Komponen Fisik & Struktur)',
    defaultSlots: ['Kondisi komponen utama', 'Kondisi struktur & pelindung']
  },
  {
    code: 'FOTO_FUNGSI',
    key: '8.3 Foto Uji Fungsi',
    label: '8.3 Foto Uji Fungsi (Pengujian Operasional & Indikator)',
    defaultSlots: ['Uji fungsi operasional', 'Uji fungsi instrumen & pengaman']
  },
  {
    code: 'FOTO_BEBAN',
    key: '8.4 Foto Uji Beban',
    label: '8.4 Foto Uji Beban / Pengujian Teknis',
    defaultSlots: ['Pelaksanaan pengujian teknis / beban', 'Pembacaan alat ukur / hasil uji']
  },
  {
    code: 'FOTO_STIKER',
    key: '8.5 Foto Stiker',
    label: '8.5 Foto Stiker (Nameplate & Stiker Riksa Uji K3)',
    defaultSlots: ['Nameplate spesifikasi unit', 'Stiker riksa uji K3']
  }
];

export function resolveDocCategoryCode(photo) {
  const rawCat = String(photo?.doc_category || photo?.docCategory || photo?.category || '')
    .trim()
    .toUpperCase();
  if (['FOTO_UNIT', 'FOTO_VISUAL', 'FOTO_FUNGSI', 'FOTO_BEBAN', 'FOTO_STIKER'].includes(rawCat)) {
    return rawCat;
  }
  const cap = String(photo?.caption || '').toLowerCase();
  if (/8\.1|foto unit|tampak depan|tampak samping|tampak belakang|keseluruhan/i.test(cap)) return 'FOTO_UNIT';
  if (/8\.2|visual|komponen|chasis|mast|garpu|fork|rangka|ban|mesin|shell|panel/i.test(cap)) return 'FOTO_VISUAL';
  if (/8\.3|uji fungsi|fungsi|operasional|indikator|lampu|klakson|safety/i.test(cap)) return 'FOTO_FUNGSI';
  if (/8\.4|uji beban|beban|defleksi|load test|hydrotest|grounding|ndt|tebal/i.test(cap)) return 'FOTO_BEBAN';
  if (/8\.5|stiker|sticker|nameplate|plat nama/i.test(cap)) return 'FOTO_STIKER';
  return 'FOTO_UNIT';
}

export function cleanPhotoCaption(rawCaption, fallback = 'Dokumentasi Riksa Uji Lapangan') {
  const text = String(rawCaption || '').trim();
  if (!text) return fallback;
  const stripped = text.replace(/^\[8\.\d\s+[^\]]+\]\s*/i, '').trim();
  return stripped || text;
}

export const EQUIPMENT_LHPP_TEMPLATES = {
  PAA_CRANE: {
    domainTitle: 'PESAWAT ANGKAT DAN PESAWAT ANGKUT',
    specialistTitle: 'Ahli K3 Pesawat Angkat dan Angkut',
    regulationRef: 'Permenaker No. 8 Tahun 2020',
    defaultUsage: 'Mengangkat dan Memindahkan Beban / Material',
    bab2Groups: [
      {
        group: 'SPESIFIKASI\nCRANE / HOIST',
        rows: [
          { label: 'Jenis Pesawat Angkat', unit: '', key: 'jenis_pesawat' },
          { label: 'Kapasitas Angkat Aman (SWL)', unit: 'ton / kg', key: 'swl' },
          { label: 'Panjang Bentang (Span)', unit: 'm', key: 'span' },
          { label: 'Tinggi Angkat Maksimum', unit: 'm', key: 'lifting_height' },
          { label: 'Panjang Lintasan (Runway)', unit: 'm', key: 'runway_length' },
          { label: 'Tipe / Kelas Operasi (FEM/ISO)', unit: '', key: 'kelas_operasi' }
        ]
      },
      {
        group: 'KECEPATAN\n& PENGGERAK',
        rows: [
          { label: 'Kecepatan Hoisting', unit: 'm/menit', key: 'hoist_speed' },
          { label: 'Kecepatan Traversing (Trolley)', unit: 'm/menit', key: 'trolley_speed' },
          { label: 'Kecepatan Travelling (Bridge)', unit: 'm/menit', key: 'travel_speed' },
          { label: 'Tipe Penggerak & Daya Motor', unit: 'kW / V / Hz', key: 'drive_type' },
          { label: 'Sistem Pengereman', unit: '', key: 'brake_type' }
        ]
      },
      {
        group: 'MEDIA ANGKAT\n& KAIT (HOOK)',
        rows: [
          { label: 'Media Angkat (Wire Rope / Chain)', unit: '', key: 'lifting_media' },
          { label: 'Diameter & Konstruksi Wire Rope / Chain', unit: 'mm', key: 'wire_rope_spec' },
          { label: 'Tipe & Kapasitas Kait (Hook)', unit: '', key: 'hook_type' },
          { label: 'Safety Latch Kait', unit: '', key: 'safety_latch' }
        ]
      }
    ],
    bab3Sections: [
      {
        lokasi: 'Struktur &\nKonstruksi',
        komponen: 'Girder / Rangka\nUtama',
        items: ['Korosi & Kondisi Cat', 'Keretakan Sambungan Las', 'Deformasi / Perubahan Bentuk', 'Baut Pengikat & End Carriage', 'Rail & Stopper Lintasan']
      },
      {
        lokasi: 'Mekanisme\nAngkat',
        komponen: 'Hoist, Drum &\nWire Rope',
        items: ['Kondisi Drum & Alur Tali', 'Keausan / Kawat Putus Wire Rope', 'Kondisi Sheave / Puli', 'Kondisi Kait (Hook) & Safety Latch', 'Pelumasan Media Angkat']
      },
      {
        lokasi: 'Sistem\nKelistrikan &\nPengaman',
        komponen: 'Panel, Pendant &\nLimit Switch',
        items: ['Panel Kontrol & Isolasi Kabel', 'Pendant / Remote Control & Emergency Stop', 'Upper / Lower Limit Switch Hoist', 'Limit Switch Trolley & Travelling', 'Overload Limiter & Alarm Peringatan', 'Penandaan Kapasitas (SWL) & Nameplate']
      }
    ],
    bab4Items: [
      'Gerakan Hoisting (Naik & Turun) Tanpa Beban',
      'Gerakan Traversing / Trolley (Kiri & Kanan)',
      'Gerakan Travelling / Bridge (Maju & Mundur)',
      'Fungsi Rem Hoist (Hoisting Brake)',
      'Fungsi Rem Trolley & Travelling',
      'Fungsi Upper & Lower Limit Switch',
      'Fungsi Emergency Stop & Tombol Kendali',
      'Kelainan Suara & Getaran Motor / Gearbox',
      'Fungsi Sirine / Rotary Lamp Peringatan'
    ],
    bab5Tests: [
      {
        title: 'A. Pengujian Beban Dinamis & Statis (Permenaker No. 8 Tahun 2020)',
        headers: ['Tahap Pengujian', 'Beban Uji (% SWL)', 'Berat Beban (kg/ton)', 'Defleksi Terukur (mm)', 'Batas Ijin Defleksi', 'Hasil / Keterangan'],
        rows: [
          ['Uji Tanpa Beban (0%)', '0%', '....................', '....................', '-', '....................'],
          ['Uji Beban Dinamis 50%', '50%', '....................', '....................', 'L / 800', '....................'],
          ['Uji Beban Dinamis 100%', '100%', '....................', '....................', 'L / 800', '....................'],
          ['Uji Beban Statis 110% - 125%', '110% / 125%', '....................', '....................', 'L / 800', '....................']
        ]
      },
      {
        title: 'B. Pemeriksaan Non-Destructive Test (NDT - MPI / PT) pada Kait (Hook) & Sambungan Kritis',
        headers: ['No', 'Komponen Diuji', 'Metode NDT', 'Indikasi', 'Hasil (ACC / REJ)', 'Keterangan'],
        rows: [
          ['1', 'Kait Utama (Main Hook)', 'MPI / PT', '....................', '........', '....................'],
          ['2', 'Sambungan Las Girder / End Carriage', 'MPI / PT', '....................', '........', '....................']
        ]
      }
    ]
  },

  PUBT: {
    domainTitle: 'BEJANA TEKANAN DAN TANGKI TIMBUN',
    specialistTitle: 'Ahli K3 Pesawat Uap dan Bejana Tekan',
    regulationRef: 'Permenaker No. 37 Tahun 2016 & ASME Sec. VIII Div. 1',
    defaultUsage: 'Menampung Udara Bertekanan / Fluida Proses',
    bab2Groups: [
      {
        group: 'DATA DESAIN\nBEJANA',
        rows: [
          { label: 'Jenis & Bentuk Bejana (Vertikal / Horizontal)', unit: '', key: 'jenis_bejana' },
          { label: 'Fluida / Media yang Diisikan', unit: '', key: 'fluida_isinya' },
          { label: 'Tekanan Desain (Design Pressure)', unit: 'bar / kg/cm²', key: 'design_pressure' },
          { label: 'Tekanan Kerja Maksimum (MAWP)', unit: 'bar / kg/cm²', key: 'max_allowable_working_pressure' },
          { label: 'Tekanan Uji Hidrostatis (Hydrotest)', unit: 'bar / kg/cm²', key: 'test_pressure' },
          { label: 'Suhu Desain / Operasi', unit: '°C', key: 'design_temperature' },
          { label: 'Volume / Kapasitas Bejana', unit: 'Liter / m³', key: 'volume_kapasitas' }
        ]
      },
      {
        group: 'DIMENSI &\nMATERIAL',
        rows: [
          { label: 'Diameter Dalam (ID)', unit: 'mm', key: 'diameter_dalam' },
          { label: 'Panjang / Tinggi Shell', unit: 'mm', key: 'shell_length' },
          { label: 'Material & Tebal Nominal Shell', unit: 'mm', key: 'shell_nominal_thk' },
          { label: 'Material & Tebal Nominal Head', unit: 'mm', key: 'head_nominal_thk' },
          { label: 'Setting Tekanan Safety Valve', unit: 'bar / kg/cm²', key: 'safety_valve_set_pressure' }
        ]
      }
    ],
    bab3Sections: [
      {
        lokasi: 'Badan Bejana\n(Shell & Head)',
        komponen: 'Dinding Luar &\nSambungan Las',
        items: ['Korosi / Karat Permukaan', 'Deformasi / Penyok / Blistering', 'Kondisi Sambungan Las Memanjang & Melingkar', 'Kondisi Nozzle, Flange & Baut Pengikat', 'Kondisi Pondasi & Support / Kaki Bejana']
      },
      {
        lokasi: 'Alat Pengaman\n& Perlengkapan',
        komponen: 'Safety Valve &\nInstrumen',
        items: ['Katup Pengaman (Safety Valve) & Segel Kalibrasi', 'Manometer / Pressure Gauge & Tanda Garis Merah', 'Katup Penguras (Drain Valve)', 'Katup Utama (Inlet / Outlet Valve)', 'Nameplate & Tanda Pengenal Bejana']
      }
    ],
    bab4Items: [
      'Pembacaan Tekanan Kerja pada Manometer',
      'Kondisi Kebocoran pada Sambungan Flange & Nozzle',
      'Kondisi Kebocoran pada Drain Valve & Pipa Saluran',
      'Kestabilan Kerja Pressure Switch / Auto Cut-Off',
      'Kondisi Getaran & Suara Abnormal saat Beroperasi',
      'Fungsi Pembuangan Kondensat (Auto / Manual Drain)'
    ],
    bab5Tests: [
      {
        title: 'A. Pengukuran Ketebalan Dinding (Ultrasonic Wall Thickness Measurement)',
        headers: ['Titik Ukur', 'Tebal Nominal (mm)', 'Tebal Minimum Ijin (mm)', 'Hasil Ukur Aktual (mm)', 'Sisa Korosi (mm)', 'Keterangan'],
        rows: [
          ['Shell Titik 1 (Atas / Kiri)', '....................', '....................', '....................', '....................', '....................'],
          ['Shell Titik 2 (Tengah)', '....................', '....................', '....................', '....................', '....................'],
          ['Shell Titik 3 (Bawah / Kanan)', '....................', '....................', '....................', '....................', '....................'],
          ['Head Atas / Kiri', '....................', '....................', '....................', '....................', '....................'],
          ['Head Bawah / Kanan', '....................', '....................', '....................', '....................', '....................']
        ]
      },
      {
        title: 'B. Pengujian Safety Valve, NDT & Uji Tekan (Hydrotest / Pneumatic)',
        headers: ['Jenis Pengujian', 'Standar / Set Pressure', 'Hasil Aktual', 'Durasi Tahan', 'Status', 'Keterangan'],
        rows: [
          ['Uji Pop-Up Safety Valve', '.................... bar', '.................... bar', '-', '........', '....................'],
          ['NDT Sambungan Las (PT/MT/UT)', 'ASME Sec. V', '....................', '-', '........', '....................'],
          ['Uji Tekan (Hydrotest)', '1.3 - 1.5 × MAWP', '.................... bar', '.......... menit', '........', '....................']
        ]
      }
    ]
  },

  PTP: {
    domainTitle: 'PESAWAT TENAGA DAN PRODUKSI',
    specialistTitle: 'Ahli K3 Pesawat Tenaga dan Produksi',
    regulationRef: 'Permenaker No. 38 Tahun 2016',
    defaultUsage: 'Pembangkitan Tenaga / Operasional Produksi Industri',
    bab2Groups: [
      {
        group: 'SPESIFIKASI\nMESIN / UNIT',
        rows: [
          { label: 'Jenis Pesawat Tenaga / Mesin Produksi', unit: '', key: 'jenis_pesawat' },
          { label: 'Kapasitas Daya / Output', unit: 'kW / kVA / HP', key: 'kapasitas_daya' },
          { label: 'Kecepatan Putaran Nominal', unit: 'RPM', key: 'putaran_rpm' },
          { label: 'Tegangan / Frekuensi Operasi', unit: 'V / Hz', key: 'tegangan_voltase' },
          { label: 'Jumlah Silinder / Tipe Penggerak', unit: '', key: 'jumlah_silinder' },
          { label: 'Sistem Transmisi (Sabuk / Rantai / Gear)', unit: '', key: 'sistem_transmisi' },
          { label: 'Sistem Pendinginan & Pelumasan', unit: '', key: 'sistem_pendingin' }
        ]
      }
    ],
    bab3Sections: [
      {
        lokasi: 'Konstruksi &\nPondasi',
        komponen: 'Rangka & Dudukan\nMesin',
        items: ['Kondisi Pondasi & Baut Angkur', 'Korosi & Keretakan Rangka Mesin', 'Kebersihan Area & Penampung Tumpahan Oli', 'Nameplate & Penandaan Bahaya K3']
      },
      {
        lokasi: 'Alat Pelindung &\nPengaman K3',
        komponen: 'Guarding &\nSafety Device',
        items: ['Pelindung Bagian Berputar / Transmisi (Guarding)', 'Tombol Emergency Stop (Fungsi & Aksesibilitas)', 'Interlock Pintu / Sensor Pengaman', 'Isolasi Panas / Pelindung Knalpot', 'Grounding Body Mesin & Panel Kontrol']
      }
    ],
    bab4Items: [
      'Start-Up Mesin & Kestabilan Putaran (RPM)',
      'Indikator Tekanan Oli & Temperatur Kerja',
      'Kebocoran Bahan Bakar, Oli & Cairan Pendingin',
      'Kondisi Gas Buang & Sistem Ventilasi Ruangan',
      'Fungsi Emergency Stop saat Mesin Beroperasi',
      'Kondisi Suara & Getaran Mekanis Abnormal'
    ],
    bab5Tests: [
      {
        title: 'A. Pengukuran Parameter Lingkungan Kerja & Pengujian Operasional',
        headers: ['Parameter Uji', 'Titik Pengukuran', 'Hasil Ukur', 'Satuan', 'NAB / Standar K3', 'Keterangan'],
        rows: [
          ['Tingkat Kebisingan', 'Sekitar Operator / Mesin', '....................', 'dBA', '≤ 85 dBA (8 jam)', '....................'],
          ['Tingkat Pencahayaan', 'Area Kerja / Panel', '....................', 'Lux', '≥ 100 - 300 Lux', '....................'],
          ['Getaran Mesin (Vibration)', 'Bearing / Pondasi', '....................', 'mm/s', 'ISO 10816', '....................'],
          ['Tahanan Pembumian Body', 'Terminal Grounding', '....................', 'Ohm', '≤ 5 Ohm', '....................'],
          ['Pengujian Safety Device / E-Stop', 'Panel & Lapangan', '....................', '-', 'Berfungsi Baik', '....................']
        ]
      }
    ]
  },

  IPP: {
    domainTitle: 'INSTALASI PENYALUR PETIR',
    specialistTitle: 'Ahli K3 Instalasi Penyalur Petir dan Listrik',
    regulationRef: 'Permenaker No. 02/MEN/1989 & Permenaker No. 31 Tahun 2015',
    defaultUsage: 'Proteksi Sambaran Petir Bangunan / Area Industri',
    bab2Groups: [
      {
        group: 'SPESIFIKASI\nPENYALUR PETIR',
        rows: [
          { label: 'Jenis Sistem (Konvensional / Elektrostatis ESE)', unit: '', key: 'jenis_instalasi' },
          { label: 'Tipe & Merk Air Terminal', unit: '', key: 'tipe_air_terminal' },
          { label: 'Radius Proteksi', unit: 'm', key: 'radius_proteksi' },
          { label: 'Tinggi Bangunan & Tinggi Tiang Finial', unit: 'm', key: 'tinggi_gedung' },
          { label: 'Jenis & Luas Penampang Down Conductor', unit: 'mm²', key: 'penampang_kabel' },
          { label: 'Jumlah Down Conductor & Bak Kontrol', unit: 'titik', key: 'jumlah_bak_kontrol' },
          { label: 'Jenis & Jumlah Elektroda Pembumian', unit: 'batang', key: 'jumlah_elektroda' }
        ]
      }
    ],
    bab3Sections: [
      {
        lokasi: 'Bagian Atas\n(Atap)',
        komponen: 'Air Terminal &\nTiang Penyangga',
        items: ['Kondisi Fisik Air Terminal / Finial', 'Kekokohan Tiang Penyangga & Kawat Penguat', 'Sambungan Klem Air Terminal ke Penghantar']
      },
      {
        lokasi: 'Penghantar\nTurun & Bak\nKontrol',
        komponen: 'Down Conductor\n& Pembumian',
        items: ['Kondisi & Jalur Kabel Down Conductor', 'Jarak Klem Penyangga & Pipa Pelindung (PVC)', 'Kondisi Bak Kontrol & Sambungan Ukur (Test Link)', 'Kondisi Elektroda Pembumian & Tanda Pengenal']
      }
    ],
    bab4Items: [
      'Kontinuitas Penghantar dari Air Terminal hingga Bak Kontrol',
      'Kondisi Sambungan Ukur (Test Link) saat Dibuka & Ditutup',
      'Kondisi Lightning Counter (bila terpasang)',
      'Kondisi Area Sekitar Bak Kontrol (Bebas Genangan / Hambatan)'
    ],
    bab5Tests: [
      {
        title: 'A. Pengukuran Tahanan Pembumian (Earth Grounding Resistance Test)',
        headers: ['No', 'Kode / Lokasi Bak Kontrol', 'Alat Ukur', 'Hasil Ukur (Ohm)', 'Standar Maksimum', 'Keterangan'],
        rows: [
          ['1', 'Bak Kontrol 1', 'Earth Tester', '....................', '≤ 5 Ohm', '....................'],
          ['2', 'Bak Kontrol 2', 'Earth Tester', '....................', '≤ 5 Ohm', '....................'],
          ['3', 'Bak Kontrol 3', 'Earth Tester', '....................', '≤ 5 Ohm', '....................']
        ]
      }
    ]
  },

  LIS: {
    domainTitle: 'INSTALASI LISTRIK',
    specialistTitle: 'Ahli K3 Bidang Listrik',
    regulationRef: 'Permenaker No. 12 Tahun 2015 & SNI 0225:2011 (PUIL 2011)',
    defaultUsage: 'Distribusi Tenaga Listrik & Penerangan Industri',
    bab2Groups: [
      {
        group: 'SPESIFIKASI\nINSTALASI LISTRIK',
        rows: [
          { label: 'Nama / Kode Panel / Gardu', unit: '', key: 'nama_panel' },
          { label: 'Sumber Daya (PLN / Genset / Trafo)', unit: 'kVA', key: 'kapasitas_daya_kva' },
          { label: 'Tegangan & Frekuensi Operasi', unit: 'V / Hz', key: 'tegangan_operasi' },
          { label: 'Tipe & Rating Pemutus Utama (ACB/MCCB)', unit: 'A', key: 'arus_nominal' },
          { label: 'Jumlah Outgoing Feeder', unit: 'sirkuit', key: 'jumlah_outgoing_feeder' },
          { label: 'Tingkat Proteksi Enclosure (IP Rating)', unit: '', key: 'tingkat_proteksi_ip' }
        ]
      }
    ],
    bab3Sections: [
      {
        lokasi: 'Ruang Panel &\nEnclosure',
        komponen: 'Konstruksi &\nKebersihan',
        items: ['Kebersihan & Akses Ruang Panel (Bebas Barang)', 'Kunci Pintu Panel & Tanda Bahaya Tegangan Tinggi', 'Diagram Garis Tunggal (Single Line Diagram)', 'Pencahayaan Ruang Panel & Ketersediaan APAR CO2']
      },
      {
        lokasi: 'Komponen\nInternal Panel',
        komponen: 'Busbar, Kabel &\nProteksi',
        items: ['Kondisi Busbar & Kode Warna Fasa (R-S-T-N-PE)', 'Kerapian Terminasi Kabel & Kondisi Isolasi', 'Kondisi Pemutus Arus (ACB / MCCB / MCB)', 'Grounding Body Panel & Pintu Panel']
      }
    ],
    bab4Items: [
      'Pembacaan Tegangan Antar Fasa (R-S, S-T, R-T) & Fasa-Netral',
      'Pembacaan Arus Beban Tiap Fasa (R, S, T)',
      'Indikator Lampu Pilot & Alat Ukur Panel (Volt/Ampere/Hz)',
      'Ketiadaan Bunyi Dengung / Percikan / Bau Panas pada Panel',
      'Fungsi Sistem Proteksi & ELCB / RCCB (bila ada)'
    ],
    bab5Tests: [
      {
        title: 'A. Pengukuran Tahanan Isolasi, Pembumian & Thermal Imaging',
        headers: ['Parameter Pengujian', 'Titik Ukur', 'Hasil Ukur', 'Satuan', 'Standar PUIL / K3', 'Keterangan'],
        rows: [
          ['Tahanan Isolasi R-S / S-T / R-T', 'Main Feeder', '....................', 'MΩ', '≥ 1 MΩ (min 1000 Ω/V)', '....................'],
          ['Tahanan Isolasi Fasa-PE', 'Main Feeder', '....................', 'MΩ', '≥ 1 MΩ', '....................'],
          ['Tahanan Pembumian Panel', 'Busbar PE / Grounding', '....................', 'Ω', '≤ 5 Ω', '....................'],
          ['Thermal Imaging Koneksi Busbar', 'Terminasi Utama', '....................', '°C', 'ΔT ≤ 15°C / Normal', '....................']
        ]
      }
    ]
  },

  IPK: {
    domainTitle: 'INSTALASI PROTEKSI KEBAKARAN',
    specialistTitle: 'Ahli K3 Bidang Penanggulangan Kebakaran',
    regulationRef: 'Permenaker No. 02/MEN/1983 & Permenaker No. 04/MEN/1980',
    defaultUsage: 'Sistem Deteksi, Alarm & Pemadaman Kebakaran Bangunan',
    bab2Groups: [
      {
        group: 'SPESIFIKASI\nPROTEKSI KEBAKARAN',
        rows: [
          { label: 'Jenis Sistem (Fire Alarm / Hydrant / Sprinkler)', unit: '', key: 'jenis_instalasi' },
          { label: 'Merk & Tipe Panel MCFA / Pompa Utama', unit: '', key: 'merk_panel_mcfa' },
          { label: 'Tipe Sistem (Addressable / Konvensional)', unit: '', key: 'tipe_sistem' },
          { label: 'Kapasitas Zona / Loop / Pompa (GPM)', unit: '', key: 'kapasitas_zona' },
          { label: 'Jumlah Smoke / Heat Detector & MCP', unit: 'titik', key: 'jumlah_smoke_detector' },
          { label: 'Jumlah Pillar Hydrant / Hose Reel / APAR', unit: 'unit', key: 'jumlah_pillar_hydrant' }
        ]
      }
    ],
    bab3Sections: [
      {
        lokasi: 'Panel Kontrol\nMCFA / Ruang\nPompa',
        komponen: 'Unit Utama &\nCatu Daya',
        items: ['Kondisi Fisik Panel MCFA & Layar Indikator', 'Catu Daya Utama & Baterai Cadangan (Backup)', 'Kondisi Pipa, Valve & Pressure Gauge Pompa', 'Penandaan Zona, Instruksi Darurat & Aksesibilitas']
      },
      {
        lokasi: 'Perangkat\nLapangan',
        komponen: 'Detektor, Alarm\n& Hydrant',
        items: ['Kondisi Smoke / Heat Detector (Bebas Debu/Penutup)', 'Kondisi Manual Call Point (MCP) & Alarm Bell/Strobe', 'Kondisi Box Hydrant, Selang, Nozzle & Kunci', 'Kondisi & Masa Berlaku Tabung APAR']
      }
    ],
    bab4Items: [
      'Kondisi Standby Panel MCFA (Normal / Tanpa Fault)',
      'Simulasi Gangguan Catu Daya Utama (Switch ke Baterai)',
      'Uji Fungsi Jockey Pump & Main Fire Pump (Auto Start)',
      'Respon Indikator Zona saat Aktivasi Detektor / MCP',
      'Bunyi Alarm Bell & Nyala Lampu Strobo saat Simulasi'
    ],
    bab5Tests: [
      {
        title: 'A. Pengujian Fungsi Detektor, Alarm & Tekanan Jaringan Hydrant',
        headers: ['Komponen / Zona Uji', 'Metode Pengujian', 'Hasil Pengukuran / Respon', 'Standar K3', 'Status', 'Keterangan'],
        rows: [
          ['Smoke Detector (Sampling)', 'Smoke Tester', '.................... detik', 'Aktif ≤ 30 detik', '........', '....................'],
          ['Heat Detector (Sampling)', 'Heat Tester', '.................... °C', 'Aktif sesuai rating', '........', '....................'],
          ['Manual Call Point (MCP)', 'Aktivasi Manual', '....................', 'Alarm & Zona Aktif', '........', '....................'],
          ['Tekanan Hydrant / Pompa', 'Flow & Pressure Gauge', '.................... bar', '≥ 4.5 bar (Nozzle)', '........', '....................']
        ]
      }
    ]
  },

  LE: {
    domainTitle: 'ELEVATOR DAN ESKALATOR',
    specialistTitle: 'Ahli K3 Elevator dan Eskalator',
    regulationRef: 'Permenaker No. 06 Tahun 2017',
    defaultUsage: 'Transportasi Vertikal Penumpang / Barang',
    bab2Groups: [
      {
        group: 'SPESIFIKASI\nELEVATOR / ESKALATOR',
        rows: [
          { label: 'Jenis Pesawat (Passenger / Freight / Escalator)', unit: '', key: 'jenis_pesawat' },
          { label: 'Kapasitas Angkut', unit: 'kg / orang', key: 'kapasitas_angkut' },
          { label: 'Kecepatan Nominal', unit: 'm/s', key: 'kecepatan_nominal' },
          { label: 'Jumlah Lantai Layanan / Pintu', unit: 'lantai', key: 'jumlah_lantai_layanan' },
          { label: 'Sistem Penggerak & Mesin Traksi', unit: '', key: 'sistem_penggerak' },
          { label: 'Tali Kawat Baja Penggantung (Wire Rope)', unit: 'mm', key: 'tali_penggantung' },
          { label: 'Tipe Safety Gear & Governor', unit: '', key: 'tipe_governor' }
        ]
      }
    ],
    bab3Sections: [
      {
        lokasi: 'Ruang Mesin &\nHoistway',
        komponen: 'Mesin Traksi,\nGovernor & Tali',
        items: ['Kondisi Ruang Mesin, Ventilasi & Pencahayaan', 'Kondisi Mesin Traksi, Rem & Sheave', 'Kondisi Wire Rope & Governor Kecepatan Lebih', 'Kondisi Ruang Luncur (Hoistway) & Pit (Kebersihan/Buffer)']
      },
      {
        lokasi: 'Sangkar (Car) &\nPintu Lantai',
        komponen: 'Car, Interlock &\nKomunikasi',
        items: ['Kondisi Sangkar, Lampu Darurat & Ventilasi', 'Sistem Interlock Pintu Lantai & Sensor Pintu', 'Interkom / Alarm Darurat & Tanda Kapasitas']
      }
    ],
    bab4Items: [
      'Kenyamanan Start, Akselerasi & Pengereman Kereta',
      'Akurasi Leveling Pintu Kereta pada Setiap Lantai',
      'Fungsi Sensor Pintu (Light Curtain / Safety Shoe)',
      'Fungsi Tombol Emergency Stop, Alarm & Interkom',
      'Fungsi Automatic Rescue Device (ARD) saat Listrik Padam'
    ],
    bab5Tests: [
      {
        title: 'A. Pengujian Beban, Kecepatan & Alat Pengaman (Permenaker No. 06 Tahun 2017)',
        headers: ['Jenis Pengujian', 'Parameter / Beban Uji', 'Hasil Pengukuran', 'Standar Ijin', 'Status', 'Keterangan'],
        rows: [
          ['Uji Kecepatan Nominal', 'Beban 0% & 100%', '.................... m/s', '± 5% Nominal', '........', '....................'],
          ['Uji Overload Device', '105% - 110% Kapasitas', '.................... kg', 'Alarm Aktif, Pintu Terbuka', '........', '....................'],
          ['Uji Governor & Safety Gear', 'Tripping Speed', '.................... m/s', '115% - 140% Nominal', '........', '....................'],
          ['Uji ARD (Simulasi Padam)', 'Cut-Off Power Utama', '.................... detik', 'Menuju Lantai Terdekat', '........', '....................']
        ]
      }
    ]
  }
};

export function resolveEquipmentTemplateKey(data = {}, report = {}) {
  const domain = String(data.domain_code || data.category_code || '').toUpperCase();
  // Klasifikasi eksplisit lebih kuat daripada kata seperti "panel" pada nama alat.
  if (domain === 'ILPP' && ['LIS', 'IPP'].includes(data.category_code)) return data.category_code;
  if (['PAPA', 'PAA'].includes(domain)) return 'PAA_CRANE';
  if (['ELEVATOR_ESKALATOR', 'ELEVATOR', 'LIFT'].includes(domain)) return 'LE';
  if (Object.hasOwn(EQUIPMENT_LHPP_TEMPLATES, domain)) return domain;
  const text = `${data.object_name || ''} ${data.equipment_type_name || ''} ${data.equipment_subtype_name || ''} ${data.category_name || ''} ${report.categoryName || ''}`.toLowerCase();

  if (/bejana|tank|tangki|boiler|ketel|kompresor|autoclave|pubt/i.test(text) || domain === 'PUBT') {
    return 'PUBT';
  }
  if (/petir|penangkal|lightning|ipp/i.test(text) || domain === 'IPP') {
    return 'IPP';
  }
  if (/listrik|trafo|panel|switchgear|cubicle|genset.*listrik|lis/i.test(text) || domain === 'LIS') {
    return 'LIS';
  }
  if (/fire|alarm|hydrant|sprinkler|apar|kebakaran|ipk/i.test(text) || domain === 'IPK') {
    return 'IPK';
  }
  if (/elevator|eskalator|lift|travelator/i.test(text) || ['LE', 'ELEVATOR', 'ELEVATOR_ESKALATOR', 'LIFT'].includes(domain)) {
    return 'LE';
  }
  if (/diesel|genset|mesin|produksi|press|conveyor|turbin|kompresor.*mesin|ptp/i.test(text) || domain === 'PTP') {
    return 'PTP';
  }
  return 'PAA_CRANE';
}

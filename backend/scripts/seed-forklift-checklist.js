import { pool, withTransaction } from '../src/database/pool.js';

const ITEMS = [
  // ==========================================
  // I. DATA UMUM (17 butir persis halaman 2 PDF — opsional karena otomatis dari data PO/Objek)
  // ==========================================
  { section: '1. Data Umum', label: 'Pemilik', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '1. Data Umum', label: 'Alamat Pemilik', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '1. Data Umum', label: 'Pemakai', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '1. Data Umum', label: 'Alamat Pemakai', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '1. Data Umum', label: 'Pengurus / Penanggung Jawab', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '1. Data Umum', label: 'Lokasi Unit', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '1. Data Umum', label: 'Jenis Pesawat', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '1. Data Umum', label: 'Nomor Seri Unit', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '1. Data Umum', label: 'Merk / Model', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '1. Data Umum', label: 'Tahun Pembuatan', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '1. Data Umum', label: 'Kapasitas Angkat', input_type: 'NUMBER', unit: 'kg', is_required: false, requires_note: false, requires_photo: false },
  { section: '1. Data Umum', label: 'Standar Yang Dipakai', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '1. Data Umum', label: 'Digunakan Untuk', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '1. Data Umum', label: 'Tanggal Diperiksa', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '1. Data Umum', label: 'Jenis Pemeriksaan', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '1. Data Umum', label: 'Nomor Ijin Pemakai', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '1. Data Umum', label: 'Diperiksa Oleh', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },

  // ==========================================
  // II. DATA TEKNIS (persis halaman 3 PDF)
  // ==========================================
  { section: '2. Data Teknis - Spesifikasi Pesawat', label: 'Perlengkapan / Attachment', input_type: 'TEXT', is_required: true, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Spesifikasi Pesawat', label: 'Kecepatan Angkat (Lifting Speed)', input_type: 'NUMBER', unit: 'm/s', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Spesifikasi Pesawat', label: 'Kecepatan Turun (Lowering Speed)', input_type: 'NUMBER', unit: 'm/s', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Spesifikasi Pesawat', label: 'Kecepatan Jalan (Travelling Speed)', input_type: 'NUMBER', unit: 'km/h', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Spesifikasi Pesawat', label: 'Beban Pusat (Load Center)', input_type: 'NUMBER', unit: 'mm', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Spesifikasi Pesawat', label: 'Panjang Garpu (L)', input_type: 'NUMBER', unit: 'mm', is_required: true, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Penggerak Utama', label: 'Jenis Penggerak Utama', input_type: 'TEXT', is_required: true, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Penggerak Utama', label: 'Putaran Mesin (Rpm)', input_type: 'NUMBER', unit: 'rpm', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Penggerak Utama', label: 'Merk / Tipe Mesin Penggerak', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Penggerak Utama', label: 'Nomor Seri Mesin / Engine', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Penggerak Utama', label: 'Tahun Pembuatan Mesin', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Penggerak Utama', label: 'Daya Mesin', input_type: 'NUMBER', unit: 'kW', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Penggerak Utama', label: 'Jumlah Silinder', input_type: 'NUMBER', unit: 'silinder', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Penggerak DC Motor', label: 'Jenis penggerak DC Motor — Type', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Penggerak DC Motor', label: 'DC Motor — Power of hydraulic motor', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Penggerak DC Motor', label: 'DC Motor — Power of drive motor', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Penggerak DC Motor', label: 'DC Motor — Battery Capacity', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Dimensi', label: 'Dimensi Panjang Unit', input_type: 'NUMBER', unit: 'mm', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Dimensi', label: 'Dimensi Lebar Unit', input_type: 'NUMBER', unit: 'mm', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Dimensi', label: 'Dimensi Tinggi Unit', input_type: 'NUMBER', unit: 'mm', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Dimensi', label: 'Tinggi Angkat Garpu Maksimal', input_type: 'NUMBER', unit: 'mm', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Dimensi', label: 'Sudut Kemiringan Mast (Tilt)', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Roda', label: 'Tekanan Roda Depan', input_type: 'NUMBER', unit: 'kPa', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Roda', label: 'Tekanan Roda Belakang', input_type: 'NUMBER', unit: 'kPa', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Roda', label: 'Ukuran & Tipe Roda Depan', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '2. Data Teknis - Roda', label: 'Ukuran & Tipe Roda Belakang', input_type: 'TEXT', is_required: false, requires_note: false, requires_photo: false },

  // ==========================================
  // III. PEMERIKSAAN VISUAL & FUNGSI (halaman 4-7 PDF)
  // Format section: "3. Visual & Fungsi - Lokasi - Komponen"
  // ==========================================
  // Kerangka Utama / Chasis -> Rangka Penguat
  { section: '3. Visual & Fungsi - Kerangka Utama / Chasis - Rangka Penguat', label: 'Korosi', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Kerangka Utama / Chasis - Rangka Penguat', label: 'Keretakan', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Kerangka Utama / Chasis - Rangka Penguat', label: 'Perubahan Bentuk', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  // Kerangka Utama / Chasis -> Pemberat (C/W)
  { section: '3. Visual & Fungsi - Kerangka Utama / Chasis - Pemberat (C/W)', label: 'Korosi (Pemberat C/W)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Kerangka Utama / Chasis - Pemberat (C/W)', label: 'Kondisi (Pemberat C/W)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  // Kerangka Utama / Chasis -> Perlengkapan Lain
  { section: '3. Visual & Fungsi - Kerangka Utama / Chasis - Perlengkapan Lain', label: 'Lantai/Dek', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Kerangka Utama / Chasis - Perlengkapan Lain', label: 'Tangga / pijakan', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Kerangka Utama / Chasis - Perlengkapan Lain', label: 'Baut-baut Pengikat', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Kerangka Utama / Chasis - Perlengkapan Lain', label: 'Dudukan Operator (Jok)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },

  // Penggerak Utama -> Sistem
  { section: '3. Visual & Fungsi - Penggerak Utama - Sistem', label: 'Pendinginan', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Sistem', label: 'Pelumas', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Sistem', label: 'Bahan bakar', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Sistem', label: 'Pemasukan udara', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Sistem', label: 'Gas buang', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Sistem', label: 'Starter', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Sistem', label: 'Motor elektrik', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },

  // Penggerak Utama -> Kelistrikan
  { section: '3. Visual & Fungsi - Penggerak Utama - Kelistrikan', label: 'Accu / Battery', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Kelistrikan', label: 'Dinamo starting', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Kelistrikan', label: 'Alternator', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Kelistrikan', label: 'Kabel Accu', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Kelistrikan', label: 'Kabel instalasi', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Kelistrikan', label: 'Lampu penerangan', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Kelistrikan', label: 'Lampu pengaman / Sign', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Kelistrikan', label: 'Klakson', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Kelistrikan', label: 'Penghapus kaca / Wiper', input_type: 'CHOICE', is_required: false, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Kelistrikan', label: 'Pengaman lebur / Sekring', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },

  // Penggerak Utama -> Dash Board
  { section: '3. Visual & Fungsi - Penggerak Utama - Dash Board', label: 'Indikator temperature', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Dash Board', label: 'Tekanan oli mesin', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Dash Board', label: 'Tekanan hidrolik', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Dash Board', label: 'Hour Meter', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Dash Board', label: 'Pemanas awal / Glow Plug', input_type: 'CHOICE', is_required: false, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Dash Board', label: 'Indikator bahan bakar', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Dash Board', label: 'Indikator beban', input_type: 'CHOICE', is_required: false, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Dash Board', label: 'Load Chart / NamePlate', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Penggerak Utama - Dash Board', label: 'Pengisian accu / Ampere', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },

  // Komponen Bagian Bawah -> Sistem Kemudi
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Sistem Kemudi', label: 'Kemudi roda', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Sistem Kemudi', label: 'Batang kemudi', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Sistem Kemudi', label: 'Kotak gigi / Gear Box', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Sistem Kemudi', label: 'Pengubah gerak / Pitman', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Sistem Kemudi', label: 'Batang tarik / Drag link', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Sistem Kemudi', label: 'Tie rod', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Sistem Kemudi', label: 'Pelumasan (Kemudi)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },

  // Komponen Bagian Bawah -> Roda
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Roda', label: 'Front (Roda)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Roda', label: 'Rear (Roda)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Roda', label: 'Baut pengikat (Roda)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Roda', label: 'Tromol / Hub', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Roda', label: 'Pelumasan (Roda)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Roda', label: 'Perlengkapan mekanis (Roda)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },

  // Komponen Bagian Bawah -> Kopling
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Kopling', label: 'Rumah kopling', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Kopling', label: 'Kondisi Kopling', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Kopling', label: 'Pelumas/oli transmisi (Kopling)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Kopling', label: 'Kebocoran transmisi (Kopling)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Kopling', label: 'Poros penghubung (Kopling)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Kopling', label: 'Perlengkapan mekanis (Kopling)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },

  // Komponen Bagian Bawah -> Gardan (Differential)
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Gardan (Differential)', label: 'Rumah gardan', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Gardan (Differential)', label: 'Kondisi gardan', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Gardan (Differential)', label: 'Pelumasan/oli gardan', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Gardan (Differential)', label: 'Kebocoran gardan', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Gardan (Differential)', label: 'Poros penghubung (Gardan)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },

  // Komponen Bagian Bawah -> Rem (Brake)
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Rem (Brake)', label: 'Kondisi rem utama', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Rem (Brake)', label: 'Kondisi rem tangan', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Rem (Brake)', label: 'Kondisi rem darurat', input_type: 'CHOICE', is_required: false, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Rem (Brake)', label: 'Kebocoran (Rem)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Rem (Brake)', label: 'Komponen mekanis (Rem)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },

  // Komponen Bagian Bawah -> Transmisi
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Transmisi', label: 'Rumah transmisi', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Transmisi', label: 'Pelumas/oli transmisi', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Transmisi', label: 'Kebocoran transmisi', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Bagian Bawah - Transmisi', label: 'Perlengkapan mekanis (Transmisi)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },

  // Attachment / Perlengkapan -> Tiang Penyangga (Mast)
  { section: '3. Visual & Fungsi - Attachment / Perlengkapan - Tiang Penyangga (Mast)', label: 'Keausan (Mast)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Attachment / Perlengkapan - Tiang Penyangga (Mast)', label: 'Keretakan (Mast)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Attachment / Perlengkapan - Tiang Penyangga (Mast)', label: 'Perubahan bentuk (Mast)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Attachment / Perlengkapan - Tiang Penyangga (Mast)', label: 'Pelumasan (Mast)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Attachment / Perlengkapan - Tiang Penyangga (Mast)', label: 'Poros dan bantalan (Mast)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },

  // Attachment / Perlengkapan -> Rantai Pengangkat (Lift Chain)
  { section: '3. Visual & Fungsi - Attachment / Perlengkapan - Rantai Pengangkat (Lift Chain)', label: 'Kondisi rantai', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Attachment / Perlengkapan - Rantai Pengangkat (Lift Chain)', label: 'Perubahan bentuk (Rantai)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Attachment / Perlengkapan - Rantai Pengangkat (Lift Chain)', label: 'Pelumasan rantai', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },

  // Komponen Hidrolik -> Tangki
  { section: '3. Visual & Fungsi - Komponen Hidrolik - Tangki', label: 'Kebocoran (Tangki Hidrolik)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Hidrolik - Tangki', label: 'Level oli hidrolik', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Hidrolik - Tangki', label: 'Kondisi oli hidrolik', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Hidrolik - Tangki', label: 'Kondisi saluran isap (Tangki)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Hidrolik - Tangki', label: 'Kondisi saluran balik', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },

  // Komponen Hidrolik -> Pompa
  { section: '3. Visual & Fungsi - Komponen Hidrolik - Pompa', label: 'Kebocoran (Pompa)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Hidrolik - Pompa', label: 'Kondisi saluran isap (Pompa)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Hidrolik - Pompa', label: 'Kondisi saluran tekan', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Hidrolik - Pompa', label: 'Fungsi (Pompa)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Hidrolik - Pompa', label: 'Kelainan suara (Pompa)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },

  // Komponen Hidrolik -> Katup Pengontrol / Control Valve
  { section: '3. Visual & Fungsi - Komponen Hidrolik - Control Valve', label: 'Kebocoran (Control Valve)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Hidrolik - Control Valve', label: 'Kondisi saluran (Control Valve)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Hidrolik - Control Valve', label: 'Fungsi relief valve', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Hidrolik - Control Valve', label: 'Fungsi Katup Silinder Angkat', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Hidrolik - Control Valve', label: 'Fungsi katup silinder ungkit', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Hidrolik - Control Valve', label: 'Fungsi katup silinder kemudi', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },

  // Komponen Hidrolik -> Aktuator
  { section: '3. Visual & Fungsi - Komponen Hidrolik - Aktuator', label: 'Kebocoran (Aktuator)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Komponen Hidrolik - Aktuator', label: 'Kondisi saluran (Aktuator)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },

  // Charging -> Sistem Pengisian Battery
  { section: '3. Visual & Fungsi - Charging - Sistem Pengisian Battery', label: 'Socket / Fitting', input_type: 'CHOICE', is_required: false, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Charging - Sistem Pengisian Battery', label: 'Kabel (Charging)', input_type: 'CHOICE', is_required: false, requires_note: false, requires_photo: false },
  { section: '3. Visual & Fungsi - Charging - Sistem Pengisian Battery', label: 'Ruangan (Charging)', input_type: 'CHOICE', is_required: false, requires_note: false, requires_photo: false },

  // ==========================================
  // IV. PEMERIKSAAN DENGAN MESIN HIDUP (26 butir persis halaman 8 PDF)
  // ==========================================
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Dinamo starter', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kerja instrument / Indikator', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kerja perlengkapan listrik (busi, rotor, dll. Pada bensin)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kebocoran oli engine', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kebocoran bahan bakar', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kebocoran air pendingin', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kebocoran oli hidrolik', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kebocoran oli transmisi', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kebocoran oli final drive', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kebocoran minyak rem', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kerja kopling', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kerja persnelling (maju mundur)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kerja rem tangan dan kaki', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kerja klakson signal alarm', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kerja lampu-lampu (rem, dim, sein, dll)', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Motor hidrolik / sistem hidrolik', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kerja silinder stir / power stering', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kerja silinder pengangkat dan perlengkapan', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kerja silinder ungkit dan perlengkapan', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kondisi gas buang', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Kerja semua tuas-tuas kontrol', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Suara berisik dari engine', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Suara berisik dari turbocharger', input_type: 'CHOICE', is_required: false, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Suara berisik dari transmisi', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Suara berisik dari pompa hidrolik', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },
  { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Suara berisik pada tutup pelindung', input_type: 'CHOICE', is_required: true, requires_note: false, requires_photo: false },

  // ==========================================
  // V. PENGUJIAN & NDT MPI (halaman 9-10 PDF)
  // ==========================================
  { section: '5. Pengujian & NDT', label: 'NDT Magnetic Particle Inspection (MPI) — Fork Kanan & Fork Kiri', input_type: 'CHOICE', is_required: true, requires_note: true, requires_photo: true },
  { section: '5. Pengujian & NDT', label: 'Pengujian Tanpa Beban', input_type: 'CHOICE', is_required: true, requires_note: true, requires_photo: false },
  { section: '5. Pengujian & NDT', label: 'Uji Beban & Defleksi Garpu (Permenaker 08/2020)', input_type: 'CHOICE', is_required: true, requires_note: true, requires_photo: true },
  { section: '5. Pengujian & NDT', label: 'Tinggi Garpu (H)', input_type: 'NUMBER', unit: 'mm', is_required: true, requires_note: false, requires_photo: false },
  { section: '5. Pengujian & NDT', label: 'X Aktual (Diagonal Garpu)', input_type: 'NUMBER', unit: 'mm', is_required: false, requires_note: false, requires_photo: false },
  { section: '5. Pengujian & NDT', label: 'Defleksi Aktual', input_type: 'NUMBER', unit: 'mm', is_required: true, requires_note: false, requires_photo: false },

  // ==========================================
  // VI. DOKUMENTASI FOTO (halaman 12-15 PDF)
  // ==========================================
  { section: '6. Dokumentasi', label: '3.1 Foto Unit (Tampak Depan & Tampak Samping)', input_type: 'PHOTO', is_required: true, requires_note: true, requires_photo: true },
  { section: '6. Dokumentasi', label: '3.2 Foto Pemeriksaan Visual & Nameplate', input_type: 'PHOTO', is_required: true, requires_note: true, requires_photo: true },
  { section: '6. Dokumentasi', label: '3.3 Foto Uji Fungsi & Mesin', input_type: 'PHOTO', is_required: true, requires_note: true, requires_photo: true },
  { section: '6. Dokumentasi', label: '3.4 Foto Uji Beban & NDT MPI', input_type: 'PHOTO', is_required: true, requires_note: true, requires_photo: true },
  { section: '6. Dokumentasi', label: '3.5 Foto Stiker Riksa Uji', input_type: 'PHOTO', is_required: true, requires_note: false, requires_photo: true },

  // ==========================================
  // VII. TEMUAN / FINDING & KESIMPULAN
  // ==========================================
  { section: '7. Temuan / Finding', label: 'Temuan Lapangan / Finding', input_type: 'LONG_TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '7. Temuan / Finding', label: 'Rekomendasi Teknis K3', input_type: 'LONG_TEXT', is_required: false, requires_note: false, requires_photo: false },
  { section: '7. Temuan / Finding', label: 'Kesimpulan Kelayakan Teknis K3', input_type: 'CHOICE', is_required: true, requires_note: true, requires_photo: false }
];

async function ensureSampleForkliftInspection(db, { categoryId, forkliftGroupId, forkliftTypeId, versionId }) {
  const { rows: existingForklift } = await db.query(
    `SELECT id FROM test_objects WHERE name ILIKE '%forklift%' LIMIT 1`
  );
  if (existingForklift.length > 0) {
    return { created: false };
  }

  const { rows: clients } = await db.query(`SELECT id FROM clients ORDER BY created_at ASC LIMIT 1`);
  const { rows: inspectors } = await db.query(
    `SELECT i.user_id AS id
     FROM inspectors i
     JOIN users u ON u.id = i.user_id
     WHERE u.email = 'ahlik3.paa@upayariksadaya.com'
     LIMIT 1`
  );
  const { rows: admins } = await db.query(
    `SELECT id FROM users WHERE role IN ('ADMIN_KANTOR', 'ADMIN_SISTEM') ORDER BY created_at ASC LIMIT 1`
  );

  if (!clients[0] || !inspectors[0] || !admins[0]) {
    return { created: false };
  }

  const clientId = clients[0].id;
  const inspectorId = inspectors[0].id;
  const adminUserId = admins[0].id;

  const { rows: objRows } = await db.query(
    `INSERT INTO test_objects (
       client_id, category_id, equipment_group_id, equipment_type_id, equipment_name_id,
       name, brand, model, serial_number, capacity, capacity_unit, install_location
     ) VALUES (
       $1, $2, $3, $4, $4,
       'Forklift TCM FG30C3', 'TCM', 'FG30C3', '2B830551', '3000', 'kg', 'Area Gedung OT'
     ) RETURNING id`,
    [clientId, categoryId, forkliftGroupId, forkliftTypeId]
  );
  const objectId = objRows[0].id;

  const { rows: orderRows } = await db.query(
    `INSERT INTO orders (
       order_no, client_id, po_number, po_date, service_type, source, status, notes, created_by
     ) VALUES (
       'ORD-FORKLIFT-DEMO-01', $1, 'PO-FORKLIFT-2026-01', CURRENT_DATE, 'PEMERIKSAAN_BERKALA',
       'DOKUMEN_PO', 'TERJADWAL', 'Unit Forklift demo untuk uji checklist & unduh LHPP', $2
     ) RETURNING id`,
    [clientId, adminUserId]
  );
  const orderId = orderRows[0].id;

  await db.query(
    `INSERT INTO order_objects (order_id, object_id, inspection_type_code, unit_status, inspector_id)
     VALUES ($1, $2, 'BERKALA', 'TERJADWAL', $3)`,
    [orderId, objectId, inspectorId]
  );

  await db.query(
    `INSERT INTO schedules (order_id, start_at, end_at, notes, created_by)
     VALUES ($1, now(), now() + interval '8 hours', 'Penugasan uji Forklift', $2)`,
    [orderId, adminUserId]
  );

  await db.query(
    `INSERT INTO assignments (order_id, inspector_id, status, assigned_by)
     VALUES ($1, $2, 'DITERIMA', $3)
     ON CONFLICT DO NOTHING`,
    [orderId, inspectorId, adminUserId]
  );

  await db.query(
    `INSERT INTO inspections (order_id, object_id, inspector_id, template_version_id, status)
     VALUES ($1, $2, $3, $4, 'DRAF')`,
    [orderId, objectId, inspectorId, versionId]
  );

  return { created: true, orderId, objectId };
}

async function seed() {
  console.log('Seeding 1:1 Forklift checklist template...');
  await withTransaction(async (db) => {
    const { rows: domRows } = await db.query(
      `SELECT code, legacy_category_id FROM inspection_domains WHERE code = 'PAPA' LIMIT 1`
    );
    const domainCode = domRows[0]?.code || 'PAPA';
    const categoryId = domRows[0]?.legacy_category_id || 1;

    const { rows: groupRows } = await db.query(
      `SELECT id FROM equipment_groups WHERE domain_code = $1 AND name ILIKE '%forklift%' ORDER BY display_order ASC LIMIT 1`,
      [domainCode]
    );
    const forkliftGroupId = groupRows[0]?.id || null;

    const { rows: typeRows } = await db.query(
      `SELECT id, name FROM equipment_types WHERE domain_code = $1 AND name ILIKE '%forklift%' ORDER BY display_order ASC LIMIT 1`,
      [domainCode]
    );
    if (!typeRows[0]) {
      throw new Error('Tidak ditemukan equipment_types untuk Forklift pada domain PAPA.');
    }
    const forkliftTypeId = typeRows[0].id;

    let { rows: tpls } = await db.query(
      `SELECT * FROM inspection_templates
       WHERE equipment_name_id = $1 OR equipment_type_id = $1 OR name ILIKE '%forklift%'
       ORDER BY created_at ASC LIMIT 1`,
      [forkliftTypeId]
    );

    let templateId;
    if (tpls.length > 0) {
      templateId = tpls[0].id;
      await db.query(
        `UPDATE inspection_templates
         SET category_id = $1,
             domain_code = $2,
             equipment_group_id = $3,
             equipment_type_id = $4,
             equipment_name_id = $4,
             name = 'Checklist Riksa Uji FORKLIFT'
         WHERE id = $5`,
        [categoryId, domainCode, forkliftGroupId, forkliftTypeId, templateId]
      );
      console.log('Updated existing template:', templateId);
    } else {
      const { rows: insertedTpl } = await db.query(
        `INSERT INTO inspection_templates
           (category_id, domain_code, equipment_group_id, equipment_type_id, equipment_name_id, name)
         VALUES ($1, $2, $3, $4, $4, 'Checklist Riksa Uji FORKLIFT')
         RETURNING *`,
        [categoryId, domainCode, forkliftGroupId, forkliftTypeId]
      );
      templateId = insertedTpl[0].id;
      console.log('Created template:', templateId);
    }

    let { rows: versions } = await db.query(
      `SELECT * FROM inspection_template_versions
       WHERE template_id = $1 AND status = 'AKTIF'
       ORDER BY version DESC LIMIT 1`,
      [templateId]
    );

    let versionId;
    if (versions.length > 0) {
      versionId = versions[0].id;
      await db.query(
        `UPDATE inspection_template_versions
         SET is_validated = true, validated_at = coalesce(validated_at, now())
         WHERE id = $1`,
        [versionId]
      );
      console.log('Found active version:', versions[0].version, versionId);
    } else {
      const { rows: insertedVer } = await db.query(
        `INSERT INTO inspection_template_versions
           (template_id, version, status, is_validated, published_at, validated_at)
         VALUES ($1, 1, 'AKTIF', true, now(), now())
         RETURNING *`,
        [templateId]
      );
      versionId = insertedVer[0].id;
      console.log('Created active version 1:', versionId);
    }

    await db.query(`DELETE FROM inspection_template_items WHERE version_id = $1`, [versionId]);

    for (let i = 0; i < ITEMS.length; i++) {
      const it = ITEMS[i];
      await db.query(
        `INSERT INTO inspection_template_items
           (version_id, seq, section, label, input_type, unit, is_required, requires_note, requires_photo)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          versionId,
          i + 1,
          it.section,
          it.label,
          it.input_type,
          it.unit || null,
          it.is_required,
          it.requires_note,
          it.requires_photo
        ]
      );
    }
    console.log(`Successfully inserted ${ITEMS.length} 1:1 checklist items into version ${versionId}!`);

    const { rowCount } = await db.query(
      `UPDATE inspections i
       SET template_version_id = $1
       FROM test_objects o
       WHERE o.id = i.object_id
         AND (LOWER(o.name) LIKE '%forklift%' OR o.equipment_name_id = $2 OR o.equipment_type_id = $2)
         AND i.status = 'DRAF'`,
      [versionId, forkliftTypeId]
    );
    console.log(`Updated ${rowCount} active DRAF inspection(s) to use this template version.`);

    const sampleRes = await ensureSampleForkliftInspection(db, {
      categoryId,
      forkliftGroupId,
      forkliftTypeId,
      versionId
    });
    if (sampleRes.created) {
      console.log(`Created sample Forklift order & DRAF inspection for ahlik3.paa@upayariksadaya.com (object: ${sampleRes.objectId}).`);
    }

    // Sinkronkan juga Master Template LHPP (output PDF/DOCX yang bisa diedit Super Admin)
    const { rows: lhppTpls } = await db.query(
      `SELECT id, active_version_id FROM lhpp_templates WHERE name ILIKE '%forklift%' ORDER BY created_at ASC LIMIT 1`
    );
    if (lhppTpls[0]) {
      const lhppTplId = lhppTpls[0].id;
      await db.query(
        `UPDATE lhpp_templates SET equipment_type_id = $1 WHERE id = $2`,
        [forkliftTypeId, lhppTplId]
      );
      if (lhppTpls[0].active_version_id) {
        const forkliftLhppSections = [
          { key: 'cover', type: 'COVER', title: 'Halaman Sampul Resmi', enabled: true },
          { key: 'identity', type: 'IDENTITY_TABLE', title: 'I. DATA UMUM', enabled: true },
          { key: 'technical', type: 'TECHNICAL_TABLE', title: 'II. DATA TEKNIS', enabled: true },
          { key: 'checklist', type: 'CHECKLIST_TABLE', title: 'III. PEMERIKSAAN VISUAL & FUNGSI', enabled: true },
          { key: 'running_engine', type: 'CHECKLIST_TABLE', title: 'IV. PEMERIKSAAN DENGAN MESIN HIDUP', enabled: true },
          { key: 'ndt_mpi', type: 'NDT_REPORT', title: 'NDT MAGNETIC PARTICLE INSPECTION TEST REPORT', enabled: true },
          { key: 'measurements', type: 'MEASUREMENT_TABLE', title: 'V. PENGUJIAN & DEFLEKSI GARPU', enabled: true },
          { key: 'conclusion', type: 'CONCLUSION', title: 'VI. KESIMPULAN', enabled: true },
          { key: 'rules', type: 'RULES_LIST', title: 'VII. SYARAT - SYARAT', enabled: true },
          { key: 'photos', type: 'PHOTOS', title: 'VIII. DOKUMENTASI', enabled: true },
          { key: 'skp', type: 'APPENDIX_SKP', title: 'LAMPIRAN SERTIFIKAT SKP & KALIBRASI', enabled: true }
        ];
        await db.query(
          `UPDATE lhpp_template_versions
           SET regulation_reference = 'Permenaker No. 8 Tahun 2020',
               sections = $1::jsonb
           WHERE id = $2`,
          [JSON.stringify(forkliftLhppSections), lhppTpls[0].active_version_id]
        );
        console.log(`Synced LHPP Template version ${lhppTpls[0].active_version_id} for Forklift.`);
      }
    }
  });

  await pool.end();
  console.log('Done!');
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});

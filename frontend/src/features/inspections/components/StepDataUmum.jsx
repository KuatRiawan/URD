import { ArrowCounterClockwise } from '@phosphor-icons/react';

const DOMAIN_STANDARD_MAP = {
  PAA: 'Permenaker No. 8 Tahun 2020',
  PAPA: 'Permenaker No. 8 Tahun 2020',
  PUBT: 'Permenaker No. 37 Tahun 2016',
  PTP: 'Permenaker No. 38 Tahun 2016',
  ILPP: 'Permenaker No. 12 Tahun 2015 & Permenaker No. 02/MEN/1989',
  LIS: 'Permenaker No. 12 Tahun 2015',
  IPP: 'Permenaker No. 02/MEN/1989',
  IPK: 'Permenaker No. 02/MEN/1983',
  LE: 'Permenaker No. 06 Tahun 2017',
  ELEVATOR_ESKALATOR: 'Permenaker No. 06 Tahun 2017'
};

export function StepDataUmum({
  inspection = {},
  draftGeneralData = {},
  setDraftGeneralData,
  readOnly = false
}) {
  const gd = draftGeneralData || {};
  const todayIso = new Date().toISOString().slice(0, 10);
  const domainKey = String(inspection.domain_code || inspection.category_code || '').toUpperCase();
  const defaultBrandModel = [inspection.brand || inspection.manufacturer, inspection.model].filter(value => value && value !== '-').join(' / ');
  const defaultCap = inspection.capacity
    ? /[a-zA-Z]/.test(String(inspection.capacity))
      ? String(inspection.capacity)
      : [inspection.capacity, inspection.capacity_unit].filter(Boolean).join(' ')
    : '';

  const poDefaults = {
    owner_name: inspection.client_name || '',
    owner_address: inspection.client_address || '',
    user_name: inspection.location_name || '',
    user_address: inspection.location_address || '',
    pic_name: inspection.contact_name || '',
    install_location: inspection.install_location || '',
    equipment_type:
      inspection.equipment_subtype_name ||
      inspection.equipment_type_name ||
      inspection.object_name ||
      '',
    serial_number: inspection.serial_number || '',
    brand_model: defaultBrandModel,
    manufacture_year: inspection.manufacture_year ? String(inspection.manufacture_year) : '',
    capacity: defaultCap,
    standard_used: DOMAIN_STANDARD_MAP[domainKey] || '',
    usage_purpose: '',
    inspection_date: inspection.inspected_at ? String(inspection.inspected_at).slice(0, 10) : '',
    inspection_type:
      inspection.inspection_type_name ||
      inspection.inspection_type_code ||
      inspection.service_type ||
      '',
    previous_permit_no: inspection.previous_permit_no || '',
    inspected_by: 'PT UPAYA RIKSA DAYA'
  };

  // Urutan field persis mengikuti tabel I. DATA UMUM pada halaman 2 referensi LHPP
  const fields = [
    { key: 'owner_name', label: 'Pemilik', placeholder: 'Nama perusahaan pemilik' },
    { key: 'owner_address', label: 'Alamat (Pemilik)', placeholder: 'Alamat pemilik unit' },
    { key: 'user_name', label: 'Pemakai', placeholder: 'Nama perusahaan / plant pemakai' },
    { key: 'user_address', label: 'Alamat (Pemakai)', placeholder: 'Alamat lokasi pemakai' },
    { key: 'pic_name', label: 'Pengurus / Penanggung Jawab', placeholder: 'Nama PIC / penanggung jawab' },
    { key: 'install_location', label: 'Lokasi Unit', placeholder: 'Area / gedung penempatan unit' },
    { key: 'equipment_type', label: 'Jenis Pesawat / Alat', placeholder: 'Contoh: Forklift' },
    { key: 'serial_number', label: 'Nomor Seri Unit', placeholder: 'Nomor seri pada nameplate', mono: true },
    { key: 'brand_model', label: 'Merek / Model', placeholder: 'Contoh: TCM / FG30C3' },
    { key: 'manufacture_year', label: 'Tahun', placeholder: 'Tahun pembuatan', mono: true },
    { key: 'capacity', label: 'Kapasitas Angkat', placeholder: 'Contoh: 3000 kg' },
    { key: 'standard_used', label: 'Standar Acuan', placeholder: 'Regulasi acuan K3' },
    { key: 'usage_purpose', label: 'Digunakan untuk', placeholder: 'Contoh: Mengangkat dan Memindahkan Material' },
    { key: 'inspection_date', label: 'Tanggal Pemeriksaan', type: 'date' },
    { key: 'inspection_type', label: 'Jenis Pemeriksaan', placeholder: 'Pertama / Berkala / Khusus' },
    { key: 'previous_permit_no', label: 'Nomor Izin Pemakai', placeholder: 'Nomor Suket / izin sebelumnya', mono: true },
    { key: 'inspected_by', label: 'Diperiksa Oleh', placeholder: 'PT UPAYA RIKSA DAYA' }
  ];

  const handleFieldChange = (key, value) => {
    if (!setDraftGeneralData) return;
    setDraftGeneralData((prev) => ({
      ...(prev || {}),
      [key]: value
    }));
  };

  const handleResetField = (key) => {
    if (!setDraftGeneralData) return;
    setDraftGeneralData((prev) => ({
      ...(prev || {}),
      [key]: null
    }));
  };

  const isModified = (key) => {
    if (gd[key] === undefined || gd[key] === null) return false;
    return String(gd[key] ?? '').trim() !== String(poDefaults[key] ?? '').trim();
  };

  const modifiedCount = fields.filter((f) => isModified(f.key)).length;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Data Umum
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Lengkapi kolom bertanda “-” sesuai kondisi lapangan. Data Booking tetap sama.
          </p>
        </div>
        {modifiedCount > 0 && (
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            {modifiedCount} kolom diubah
          </span>
        )}
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {fields.map((f) => {
          const currentVal = gd[f.key] !== undefined && gd[f.key] !== null ? gd[f.key] : poDefaults[f.key];
          const modified = isModified(f.key);

          return (
            <div
              key={f.key}
              className={`px-4 py-2.5 grid grid-cols-1 sm:grid-cols-12 gap-1.5 sm:gap-3 items-center ${
                modified ? 'bg-amber-50/40 dark:bg-amber-950/15' : ''
              }`}
            >
              <div className="sm:col-span-4 flex items-center justify-between sm:justify-start gap-2">
                <label
                  htmlFor={`bab1-${f.key}`}
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {f.label}
                </label>
                <div className="flex items-center gap-1 shrink-0">
                  {modified ? (
                    <>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                        Diubah
                      </span>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => handleResetField(f.key)}
                          title="Kembalikan ke nilai Booking"
                          aria-label={`Kembalikan ${f.label} ke nilai Booking`}
                          className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        >
                          <ArrowCounterClockwise size={13} weight="bold" />
                        </button>
                      )}
                    </>
                  ) : null}
                </div>
              </div>

              <div className="sm:col-span-8">
                <input
                  id={`bab1-${f.key}`}
                  type={f.type || 'text'}
                  max={f.type === 'date' ? todayIso : undefined}
                  disabled={readOnly}
                  value={currentVal === '-' ? '' : currentVal}
                  maxLength={f.key === 'serial_number' ? 120 : undefined}
                  title={f.placeholder}
                  onChange={(e) => handleFieldChange(f.key, e.target.value)}
                  placeholder="-"
                  className={`w-full min-h-[40px] px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#C81E1E]/30 disabled:bg-slate-50 disabled:text-slate-600 dark:disabled:bg-slate-800/50 dark:disabled:text-slate-400 ${
                    f.mono ? 'font-mono' : ''
                  }`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

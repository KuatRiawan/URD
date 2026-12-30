import { ArrowCounterClockwise } from '@phosphor-icons/react';
import { cleanFactualText, stripUnitOrderSuffix, toJakartaDateInput } from '../utils/factualDataUmum.js';

const INSPECTION_TYPE_LABEL_MAP = {
  PERTAMA: 'Pemeriksaan Pertama',
  BERKALA: 'Pemeriksaan Berkala',
  KHUSUS: 'Pemeriksaan Khusus',
  ULANG: 'Pemeriksaan Ulang',
  PEMERIKSAAN_PERTAMA: 'Pemeriksaan Pertama',
  PEMERIKSAAN_BERKALA: 'Pemeriksaan Berkala',
  PEMERIKSAAN_KHUSUS: 'Pemeriksaan Khusus',
  PEMERIKSAAN_ULANG: 'Pemeriksaan Ulang'
};

export function StepDataUmum({
  inspection = {},
  draftGeneralData = {},
  setDraftGeneralData,
  readOnly = false
}) {
  const gd = draftGeneralData || {};
  const domainKey = String(inspection.domain_code || inspection.category_code || '').toUpperCase();
  const defaultBrandModel = [
    cleanFactualText(inspection.brand || inspection.manufacturer),
    cleanFactualText(inspection.model)
  ].filter(Boolean).join(' / ');
  const rawCap = cleanFactualText(inspection.capacity);
  const rawCapUnit = cleanFactualText(inspection.capacity_unit);
  const defaultCap = rawCap
    ? /[a-zA-Z]/.test(rawCap)
      ? rawCap
      : [rawCap, rawCapUnit].filter(Boolean).join(' ')
    : '';
  const typeCodeKey = String(inspection.inspection_type_code || inspection.service_type || '').toUpperCase();
  const defaultInspectionType =
    cleanFactualText(inspection.inspection_type_name) ||
    INSPECTION_TYPE_LABEL_MAP[typeCodeKey] ||
    '';

  const poDefaults = {
    owner_name: cleanFactualText(inspection.client_name),
    owner_address: cleanFactualText(inspection.client_address),
    user_name: '',
    user_address: cleanFactualText(inspection.location_address),
    pic_name: cleanFactualText(inspection.contact_name),
    install_location: cleanFactualText(inspection.install_location),
    equipment_type: stripUnitOrderSuffix(
      inspection.equipment_subtype_name ||
      inspection.equipment_type_name ||
      inspection.object_name
    ),
    serial_number: cleanFactualText(inspection.serial_number),
    brand_model: defaultBrandModel,
    manufacture_year: inspection.manufacture_year ? String(inspection.manufacture_year) : '',
    capacity: defaultCap,
    standard_used: cleanFactualText(inspection.template_regulation_reference),
    usage_purpose: '',
    inspection_date: toJakartaDateInput(inspection.activity_date || inspection.inspected_at),
    inspection_type: defaultInspectionType,
    previous_permit_no: cleanFactualText(inspection.previous_permit_no),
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
    {
      key: 'capacity',
      label: ['PAA', 'PAPA'].includes(domainKey) ? 'Kapasitas Angkat' : 'Kapasitas',
      placeholder: ['PAA', 'PAPA'].includes(domainKey) ? 'Contoh: 3000 kg' : 'Contoh: 500 kVA / 1000 L'
    },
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

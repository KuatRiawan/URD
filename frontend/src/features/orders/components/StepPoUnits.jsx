import { useMemo, useState } from 'react';
import {
  CaretDown,
  CaretUp,
  Copy,
  FileCsv,
  MagnifyingGlass,
  Minus,
  Plus,
  Trash
} from '@phosphor-icons/react';

export function StepPoUnits({
  clientMode,
  createForm,
  setCreateForm,
  clientObjects = [],
  toggleObjectSelection,
  newUnitRow,
  setNewUnitRow,
  categories = [],
  handleAddInlineUnit,
  removeInlineUnit,
  handleOpenCsvImport
}) {
  const showRegisteredTab = clientMode === 'EXISTING';
  const [activeTab, setActiveTab] = useState(
    showRegisteredTab && clientObjects.length > 0 ? 'REGISTERED' : 'NEW'
  );
  const [showOptional, setShowOptional] = useState(false);
  const [objectQuery, setObjectQuery] = useState('');
  const [objectCatFilter, setObjectCatFilter] = useState('');

  const categoryCodeMap = useMemo(() => {
    const map = new Map();
    categories.forEach((cat) => map.set(Number(cat.id), cat.code));
    return map;
  }, [categories]);

  const filteredObjects = useMemo(() => {
    const q = objectQuery.trim().toLowerCase();
    return clientObjects.filter((obj) => {
      if (objectCatFilter && String(obj.category_code || '') !== objectCatFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(obj.name || '').toLowerCase().includes(q) ||
        String(obj.serial_number || '').toLowerCase().includes(q) ||
        String(obj.suket_no || '').toLowerCase().includes(q)
      );
    });
  }, [clientObjects, objectQuery, objectCatFilter]);

  const totalNewUnits = createForm.units.reduce((sum, u) => sum + Number(u.quantity || 1), 0);
  const totalRegisteredSelected = createForm.objectIds.length;
  const totalSelectedAll = totalNewUnits + totalRegisteredSelected;

  const currentTab = showRegisteredTab ? activeTab : 'NEW';

  const allFilteredSelected =
    filteredObjects.length > 0 &&
    filteredObjects.every((obj) => createForm.objectIds.includes(obj.id));

  const updateInlineQty = (idx, delta) => {
    if (typeof setCreateForm !== 'function') return;
    setCreateForm((prev) => ({
      ...prev,
      units: prev.units.map((unit, i) => {
        if (i !== idx) return unit;
        const nextQty = Math.min(20, Math.max(1, Number(unit.quantity || 1) + delta));
        return { ...unit, quantity: nextQty };
      })
    }));
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Header ringkas + mode tab jika klien terdaftar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {showRegisteredTab ? (
          <div
            role="tablist"
            aria-label="Sumber unit alat"
            className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/70"
          >
            <button
              type="button"
              role="tab"
              aria-selected={currentTab === 'NEW'}
              onClick={() => setActiveTab('NEW')}
              className={`min-h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                currentTab === 'NEW'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>Tambah Unit Baru</span>
              {totalNewUnits > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#C81E1E] text-white tabular-nums">
                  {totalNewUnits}
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={currentTab === 'REGISTERED'}
              onClick={() => setActiveTab('REGISTERED')}
              className={`min-h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                currentTab === 'REGISTERED'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>Unit Terdaftar</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                  totalRegisteredSelected > 0
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {totalRegisteredSelected}/{clientObjects.length}
              </span>
            </button>
          </div>
        ) : (
          <p className="font-bold text-slate-900 dark:text-white">Daftar Unit Baru</p>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleOpenCsvImport(null)}
            className="min-h-9 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shadow-2xs"
          >
            <FileCsv size={15} weight="bold" />
            <span>Impor CSV Unit</span>
          </button>
          {totalSelectedAll > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-bold tabular-nums">
              Total: {totalSelectedAll} unit
            </span>
          )}
        </div>
      </div>

      {/* Tab 1: Unit Terdaftar */}
      {showRegisteredTab && currentTab === 'REGISTERED' && (
        <div className="space-y-2.5">
          {!createForm.clientId ? (
            <p className="text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50/50 dark:bg-slate-800/20 text-center">
              Pilih perusahaan klien pada Langkah 2 untuk menampilkan unit terdaftar.
            </p>
          ) : clientObjects.length === 0 ? (
            <div className="text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-slate-50/50 dark:bg-slate-800/20 space-y-2">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Belum ada unit terdaftar untuk klien ini.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('NEW')}
                className="text-xs font-bold text-[#C81E1E] hover:underline cursor-pointer"
              >
                + Tambah unit baru
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="relative flex-1">
                  <MagnifyingGlass
                    size={14}
                    weight="bold"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="search"
                    value={objectQuery}
                    onChange={(e) => setObjectQuery(e.target.value)}
                    placeholder="Cari nama alat, SN, atau No. Suket"
                    aria-label="Cari unit terdaftar"
                    className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <select
                  value={objectCatFilter}
                  onChange={(e) => setObjectCatFilter(e.target.value)}
                  aria-label="Filter kategori unit terdaftar"
                  className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  <option value="">Semua Kategori</option>
                  {categories.map((cat) => (
                    <option key={cat.code} value={cat.code}>
                      {cat.code} - {cat.name}
                    </option>
                  ))}
                </select>
                {filteredObjects.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      filteredObjects.forEach((obj) => {
                        const selected = createForm.objectIds.includes(obj.id);
                        if (allFilteredSelected && selected) toggleObjectSelection(obj.id);
                        if (!allFilteredSelected && !selected) toggleObjectSelection(obj.id);
                      });
                    }}
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-[#C81E1E] dark:text-rose-400 hover:bg-rose-50/50 dark:hover:bg-rose-950/20 whitespace-nowrap cursor-pointer"
                  >
                    {allFilteredSelected ? 'Batal Pilih' : 'Pilih Semua'}
                  </button>
                )}
              </div>

              <div className="max-h-60 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                {filteredObjects.length === 0 ? (
                  <p className="p-4 text-center text-xs text-slate-400">
                    Tidak ada unit yang cocok dengan pencarian.
                  </p>
                ) : (
                  filteredObjects.map((obj) => {
                    const isSelected = createForm.objectIds.includes(obj.id);
                    return (
                      <label
                        key={obj.id}
                        className={`flex items-center gap-3 px-3 py-2.5 text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-rose-50/60 dark:bg-rose-950/20'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleObjectSelection(obj.id)}
                          className="h-4 w-4 rounded border-slate-300 text-[#C81E1E] focus:ring-[#C81E1E] cursor-pointer shrink-0"
                        />
                        <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-semibold text-slate-900 dark:text-white truncate">
                              {obj.name}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                              {obj.category_code}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                            <span className="font-mono">SN: {obj.serial_number || '-'}</span>
                            {obj.suket_no && (
                              <span className="hidden sm:inline font-mono text-emerald-700 dark:text-emerald-400">
                                · {obj.suket_no}
                              </span>
                            )}
                          </div>
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Tab 2: Tambah Unit Baru (Ringkas 1 baris + detail opsional) */}
      {currentTab === 'NEW' && (
        <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-4">
              <label
                htmlFor="booking-unit-categoryId"
                className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Kategori K3
              </label>
              <select
                id="booking-unit-categoryId"
                value={newUnitRow.categoryId}
                onChange={(e) => setNewUnitRow({ ...newUnitRow, categoryId: Number(e.target.value) })}
                className="w-full h-10 px-3 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.code} - {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4">
              <label
                htmlFor="booking-unit-name"
                className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Nama Alat
              </label>
              <input
                type="text"
                id="booking-unit-name"
                value={newUnitRow.name}
                onChange={(e) => setNewUnitRow({ ...newUnitRow, name: e.target.value })}
                placeholder="Misal: Overhead Crane 10T"
                className="w-full h-10 px-3 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>

            <div className="sm:col-span-4 flex items-end gap-2">
              <div className="w-20 shrink-0">
                <label
                  htmlFor="booking-unit-quantity"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Qty
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  id="booking-unit-quantity"
                  value={newUnitRow.quantity}
                  onChange={(e) => setNewUnitRow({ ...newUnitRow, quantity: Number(e.target.value) })}
                  className="w-full h-10 px-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-center font-bold tabular-nums"
                />
              </div>
              <button
                type="button"
                onClick={handleAddInlineUnit}
                className="flex-1 h-10 px-3 inline-flex items-center justify-center gap-1 text-xs font-bold text-white bg-[#C81E1E] hover:bg-[#a11616] rounded-lg transition-colors cursor-pointer shadow-2xs"
              >
                <Plus size={14} weight="bold" />
                <span>Tambah</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowOptional((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            {showOptional ? <CaretUp size={13} weight="bold" /> : <CaretDown size={13} weight="bold" />}
            <span>Detail opsional (Kapasitas &amp; Lokasi)</span>
          </button>

          {showOptional && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div>
                <label
                  htmlFor="booking-unit-capacity"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Kapasitas / Beban Maksimal
                </label>
                <input
                  type="text"
                  id="booking-unit-capacity"
                  value={newUnitRow.capacity}
                  onChange={(e) => setNewUnitRow({ ...newUnitRow, capacity: e.target.value })}
                  placeholder="Contoh: 10 Ton"
                  className="w-full h-10 px-3 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="booking-unit-installLocation"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Lokasi Area Kerja / Pabrik
                </label>
                <input
                  type="text"
                  id="booking-unit-installLocation"
                  value={newUnitRow.installLocation}
                  onChange={(e) => setNewUnitRow({ ...newUnitRow, installLocation: e.target.value })}
                  placeholder="Contoh: Workshop Bay 2"
                  className="w-full h-10 px-3 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Daftar ringkas unit baru yang sudah ditambahkan */}
      {createForm.units.length > 0 && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            <span>Unit Baru Ditambahkan ({createForm.units.length} baris)</span>
            <span className="tabular-nums">{totalNewUnits} unit</span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
            {createForm.units.map((u, idx) => (
              <div
                key={`${u.name}-${u.serialNumber || ''}-${idx}`}
                className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                      {categoryCodeMap.get(Number(u.categoryId)) || 'K3'}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white truncate">
                      {u.name}
                    </span>
                  </div>
                  {(u.capacity || u.installLocation) && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {[u.capacity, u.installLocation].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70">
                    <button
                      type="button"
                      onClick={() => updateInlineQty(idx, -1)}
                      disabled={Number(u.quantity || 1) <= 1}
                      aria-label={`Kurangi jumlah ${u.name}`}
                      className="h-8 w-8 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
                    >
                      <Minus size={12} weight="bold" />
                    </button>
                    <span className="min-w-[26px] text-center font-bold tabular-nums text-slate-900 dark:text-white">
                      {u.quantity || 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateInlineQty(idx, 1)}
                      disabled={Number(u.quantity || 1) >= 20}
                      aria-label={`Tambah jumlah ${u.name}`}
                      className="h-8 w-8 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus size={12} weight="bold" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('NEW');
                      if (u.capacity || u.installLocation) setShowOptional(true);
                      setNewUnitRow({
                        categoryId: u.categoryId,
                        name: u.name,
                        manufacturer: u.manufacturer || '',
                        serialNumber: '',
                        capacity: u.capacity || '',
                        installLocation: u.installLocation || '',
                        quantity: 1,
                        attributes: u.attributes || {}
                      });
                    }}
                    title="Duplikasi spesifikasi unit ini ke formulir"
                    aria-label={`Duplikasi ${u.name}`}
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-[#C81E1E] hover:border-[#C81E1E] cursor-pointer"
                  >
                    <Copy size={13} weight="bold" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeInlineUnit(idx)}
                    title="Hapus unit dari Booking"
                    aria-label={`Hapus ${u.name}`}
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/20 text-red-600 hover:text-red-800 dark:text-red-400 cursor-pointer"
                  >
                    <Trash size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

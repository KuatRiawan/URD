import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Buildings,
  CaretDown,
  Check,
  MagnifyingGlass,
  MapPin,
  Plus,
  User,
  X
} from '@phosphor-icons/react';

export function StepPoClient({
  createForm,
  setCreateForm,
  clientMode,
  setClientMode,
  clients = [],
  clientLocations = [],
  clientContacts = [],
  handleClientChange,
  setError
}) {
  const activeContacts = clientContacts.filter((c) => c.is_active !== false);

  const [clientQuery, setClientQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const comboboxRef = useRef(null);

  const selectedClient = useMemo(
    () => clients.find((c) => String(c.id) === String(createForm.clientId)) || null,
    [clients, createForm.clientId]
  );

  const filteredClients = useMemo(() => {
    const q = clientQuery.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.industry || '').toLowerCase().includes(q) ||
        (c.address || '').toLowerCase().includes(q)
    );
  }, [clients, clientQuery]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (comboboxRef.current && !comboboxRef.current.contains(event.target)) {
        setDropdownOpen(false);
        setClientQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectClientOption = (client) => {
    handleClientChange(client.id);
    setClientQuery('');
    setDropdownOpen(false);
    setError('');
  };

  const clearSelectedClient = () => {
    handleClientChange('');
    setClientQuery('');
    setHighlightedIndex(0);
    setDropdownOpen(true);
  };

  const switchToNewClientWithQuery = () => {
    const typed = clientQuery.trim();
    setClientMode('NEW');
    if (typed) {
      setCreateForm((prev) => ({ ...prev, newClientName: typed }));
    }
    setClientQuery('');
    setDropdownOpen(false);
    setError('');
  };

  const handleComboboxKeyDown = (e) => {
    if (!dropdownOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setDropdownOpen(true);
      return;
    }
    if (e.key === 'Escape') {
      setDropdownOpen(false);
      setClientQuery('');
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredClients.length ? (prev + 1) % filteredClients.length : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredClients.length
          ? (prev - 1 + filteredClients.length) % filteredClients.length
          : 0
      );
    } else if (e.key === 'Enter' && dropdownOpen) {
      e.preventDefault();
      const target = filteredClients[highlightedIndex];
      if (target) {
        selectClientOption(target);
      } else if (clientQuery.trim()) {
        switchToNewClientWithQuery();
      }
    }
  };

  const handleSelectLocation = (locId) => {
    if (!locId) {
      setCreateForm((prev) => ({
        ...prev,
        locationId: '',
        locationName: '',
        locationAddress: '',
        locationCity: ''
      }));
      return;
    }
    const loc = clientLocations.find((l) => l.id === locId);
    if (loc) {
      setCreateForm((prev) => ({
        ...prev,
        locationId: loc.id,
        locationName: loc.name,
        locationAddress: loc.address,
        locationCity: loc.city || ''
      }));
    }
  };

  const handleSelectContact = (ctId) => {
    if (!ctId) {
      setCreateForm((prev) => ({
        ...prev,
        contactId: '',
        contactName: '',
        contactPosition: 'PIC K3 / HSE',
        contactPhone: '',
        contactEmail: ''
      }));
      return;
    }
    const ct = clientContacts.find((c) => c.id === ctId);
    if (ct) {
      setCreateForm((prev) => ({
        ...prev,
        contactId: ct.id,
        contactName: ct.name,
        contactPosition: ct.position || 'PIC K3 / HSE',
        contactPhone: ct.phone || '',
        contactEmail: ct.email || ''
      }));
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-4 text-xs">
        {/* Pilih atau Input Klien */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="po-client-select" className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Buildings size={16} className="text-[#C81E1E]" weight="bold" />
              <span>Perusahaan Klien *</span>
            </label>
            <button
              type="button"
              onClick={() => {
                setClientMode((prev) => (prev === 'EXISTING' ? 'NEW' : 'EXISTING'));
                setError('');
              }}
              className="text-xs font-bold text-[#C81E1E] dark:text-red-400 hover:underline cursor-pointer"
            >
              {clientMode === 'EXISTING'
                ? '+ Input Klien Baru Sekaligus'
                : 'Pilih dari Klien Terdaftar'}
            </button>
          </div>
          {clientMode === 'EXISTING' ? (
            <div ref={comboboxRef} className="relative">
              <div className="relative flex items-center">
                <MagnifyingGlass
                  size={15}
                  weight="bold"
                  className="pointer-events-none absolute left-3 text-slate-400"
                />
                <input
                  id="po-client-select"
                  type="text"
                  role="combobox"
                  aria-expanded={dropdownOpen}
                  aria-controls="po-client-listbox"
                  aria-autocomplete="list"
                  autoComplete="off"
                  value={dropdownOpen ? clientQuery : selectedClient ? selectedClient.name : clientQuery}
                  onFocus={() => {
                    setDropdownOpen(true);
                    setHighlightedIndex(0);
                  }}
                  onChange={(e) => {
                    setClientQuery(e.target.value);
                    setHighlightedIndex(0);
                    setDropdownOpen(true);
                    if (createForm.clientId) {
                      handleClientChange('');
                    }
                  }}
                  onKeyDown={handleComboboxKeyDown}
                  placeholder={
                    selectedClient
                      ? selectedClient.name
                      : 'Cari nama perusahaan klien atau bidang industri...'
                  }
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-16 text-xs font-semibold text-slate-900 dark:text-slate-100 placeholder:font-normal placeholder:text-slate-400 focus:outline-hidden focus:ring-1 focus:ring-[#C81E1E]"
                />
                <div className="absolute right-2 flex items-center gap-1">
                  {(selectedClient || clientQuery) && (
                    <button
                      type="button"
                      onClick={clearSelectedClient}
                      aria-label="Hapus pilihan klien"
                      className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <X size={13} weight="bold" />
                    </button>
                  )}
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setDropdownOpen((prev) => !prev)}
                    aria-label="Buka daftar klien"
                    className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <CaretDown
                      size={13}
                      weight="bold"
                      className={`transition-transform ${dropdownOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                </div>
              </div>

              {dropdownOpen && (
                <div
                  id="po-client-listbox"
                  role="listbox"
                  className="absolute left-0 right-0 mt-1.5 z-30 max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg divide-y divide-slate-100 dark:divide-slate-800"
                >
                  {filteredClients.length === 0 ? (
                    <div className="p-3 text-center space-y-2">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Klien &ldquo;{clientQuery.trim()}&rdquo; tidak ditemukan.
                      </p>
                      <button
                        type="button"
                        onClick={switchToNewClientWithQuery}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C81E1E] text-white text-xs font-semibold hover:bg-[#a11616] transition-colors cursor-pointer"
                      >
                        <Plus size={13} weight="bold" />
                        <span>Daftarkan sebagai Klien Baru</span>
                      </button>
                    </div>
                  ) : (
                    filteredClients.map((c, idx) => {
                      const isSelected = String(c.id) === String(createForm.clientId);
                      const isHighlighted = idx === highlightedIndex;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onMouseEnter={() => setHighlightedIndex(idx)}
                          onClick={() => selectClientOption(c)}
                          className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-rose-50/70 dark:bg-rose-950/30 text-[#C81E1E] dark:text-rose-300'
                              : isHighlighted
                              ? 'bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-white'
                              : 'text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">{c.name}</p>
                            {(c.industry || c.address) && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {[c.industry, c.address].filter(Boolean).join(' · ')}
                              </p>
                            )}
                          </div>
                          {isSelected && <Check size={14} weight="bold" className="shrink-0 text-[#C81E1E]" />}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          ) : (
            <input
              id="po-client-name"
              type="text"
              value={createForm.newClientName}
              onChange={(e) =>
                setCreateForm((prev) => ({ ...prev, newClientName: e.target.value }))
              }
              placeholder="Ketik Nama Perusahaan Klien Baru *"
              className="w-full h-10 rounded-lg border border-[#C81E1E] bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-1 focus:ring-[#C81E1E]"
            />
          )}
        </div>

        {/* Input Tambahan Klien Baru */}
        {clientMode === 'NEW' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-200 dark:border-slate-700/60">
            <div>
              <label htmlFor="new-client-industry" className="block font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                Bidang Industri Klien Baru
              </label>
              <input
                id="new-client-industry"
                type="text"
                value={createForm.newClientIndustry}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, newClientIndustry: e.target.value }))
                }
                placeholder="Contoh: Manufaktur, Konstruksi, Logistik..."
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-1 focus:ring-slate-400"
              />
            </div>
            <div>
              <label htmlFor="new-client-address" className="block font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                Alamat Kantor Perusahaan Klien
              </label>
              <input
                id="new-client-address"
                type="text"
                value={createForm.newClientAddress}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, newClientAddress: e.target.value }))
                }
                placeholder="Alamat lengkap kantor pusat..."
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-1 focus:ring-slate-400"
              />
            </div>
          </div>
        )}

        {/* Bagian Lokasi Pabrik / Site Pelaksanaan Pemeriksaan */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-700/60 space-y-3">
          <div className="flex items-center justify-between">
            <div className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <MapPin size={16} className="text-[#C81E1E]" weight="bold" />
              <span>Lokasi Pabrik / Site Pelaksanaan Riksa Uji</span>
            </div>
            {clientMode === 'EXISTING' && clientLocations.length > 0 && (
              <span className="text-[11px] font-semibold text-slate-500">
                {clientLocations.length} lokasi terdaftar
              </span>
            )}
          </div>

          {clientMode === 'EXISTING' && clientLocations.length > 0 && (
            <div>
              <label htmlFor="po-location-select" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Pilih dari Lokasi Cabang / Site Terdaftar:
              </label>
              <select
                id="po-location-select"
                value={createForm.locationId || ''}
                onChange={(e) => handleSelectLocation(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100 cursor-pointer focus:outline-hidden focus:ring-1 focus:ring-slate-400"
              >
                <option value="">+ Input Lokasi / Site Baru Manual...</option>
                {clientLocations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} {loc.city ? `(${loc.city})` : ''} · {loc.address}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="po-location-name" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nama Lokasi / Site *
              </label>
              <input
                id="po-location-name"
                type="text"
                value={createForm.locationName}
                onChange={(e) =>
                  setCreateForm((prev) => ({
                    ...prev,
                    locationName: e.target.value,
                    locationId: ''
                  }))
                }
                placeholder="Misal: Plant Cikarang / Workshop A"
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-1 focus:ring-slate-400"
              />
            </div>
            <div>
              <label htmlFor="po-location-address" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Alamat Lokasi Pemeriksaan
              </label>
              <input
                id="po-location-address"
                type="text"
                value={createForm.locationAddress}
                onChange={(e) =>
                  setCreateForm((prev) => ({
                    ...prev,
                    locationAddress: e.target.value,
                    locationId: ''
                  }))
                }
                placeholder="Jl. Industri Raya Blok..."
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-1 focus:ring-slate-400"
              />
            </div>
            <div>
              <label htmlFor="po-location-city" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Kota / Kabupaten
              </label>
              <input
                id="po-location-city"
                type="text"
                value={createForm.locationCity}
                onChange={(e) =>
                  setCreateForm((prev) => ({
                    ...prev,
                    locationCity: e.target.value,
                    locationId: ''
                  }))
                }
                placeholder="Misal: Bekasi / Karawang"
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-1 focus:ring-slate-400"
              />
            </div>
          </div>
        </div>

        {/* Bagian Kontak PIC K3 / HSE Klien */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-700/60 space-y-3">
          <div className="flex items-center justify-between">
            <div className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <User size={16} className="text-[#C81E1E]" weight="bold" />
              <span>Kontak PIC K3 / HSE Klien</span>
            </div>
            {clientMode === 'EXISTING' && activeContacts.length > 0 && (
              <span className="text-[11px] font-semibold text-slate-500">
                {activeContacts.length} kontak terdaftar
              </span>
            )}
          </div>

          {clientMode === 'EXISTING' && activeContacts.length > 0 && (
            <div>
              <label htmlFor="po-contact-select" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Pilih dari Kontak PIC Terdaftar:
              </label>
              <select
                id="po-contact-select"
                value={createForm.contactId || ''}
                onChange={(e) => handleSelectContact(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100 cursor-pointer focus:outline-hidden focus:ring-1 focus:ring-slate-400"
              >
                <option value="">+ Input Kontak PIC Baru Manual...</option>
                {activeContacts.map((ct) => {
                  const tags = [];
                  if (ct.is_primary) tags.push('PIC Utama');
                  if (ct.is_reminder_recipient) tags.push('Reminder');
                  const tagStr = tags.length ? `[${tags.join(', ')}] ` : '';
                  return (
                    <option key={ct.id} value={ct.id}>
                      {tagStr}{ct.name} · {ct.position || 'PIC'} ({ct.phone || 'No telp -'})
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="po-contact-name" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nama Kontak PIC *
              </label>
              <input
                id="po-contact-name"
                type="text"
                value={createForm.contactName}
                onChange={(e) =>
                  setCreateForm((prev) => ({
                    ...prev,
                    contactName: e.target.value,
                    contactId: ''
                  }))
                }
                placeholder="Misal: Bpk. Hendra"
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-1 focus:ring-slate-400"
              />
            </div>
            <div>
              <label htmlFor="po-contact-phone" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                No. WhatsApp / Telepon PIC *
              </label>
              <input
                id="po-contact-phone"
                type="text"
                value={createForm.contactPhone}
                onChange={(e) =>
                  setCreateForm((prev) => ({
                    ...prev,
                    contactPhone: e.target.value,
                    contactId: ''
                  }))
                }
                placeholder="Misal: 081234567890"
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-1 focus:ring-slate-400"
              />
            </div>
            <div>
              <label htmlFor="po-contact-email" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Email PIC Klien
              </label>
              <input
                id="po-contact-email"
                type="email"
                value={createForm.contactEmail}
                onChange={(e) =>
                  setCreateForm((prev) => ({
                    ...prev,
                    contactEmail: e.target.value,
                    contactId: ''
                  }))
                }
                placeholder="Misal: hse@klien.co.id"
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-1 focus:ring-slate-400"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

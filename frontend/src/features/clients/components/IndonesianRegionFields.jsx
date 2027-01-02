import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CaretDown, Check, MagnifyingGlass, X } from '@phosphor-icons/react';
import { api } from '../../../lib/api/axios.js';

function SearchableRegionCombobox({
  id,
  label,
  options,
  value,
  onSelect,
  placeholder,
  emptyText = 'Tidak ditemukan',
  disabled = false,
  required = false
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef(null);
  const listboxId = `${id}-listbox`;

  const selectedOption = useMemo(
    () => options.find((opt) => String(opt.id) === String(value)) || null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => String(opt.name || '').toLowerCase().includes(q));
  }, [options, query]);

  useEffect(() => {
    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (disabled) {
      setOpen(false);
      setQuery('');
    }
  }, [disabled]);

  const chooseOption = (opt) => {
    onSelect(opt ? String(opt.id) : '');
    setQuery('');
    setOpen(false);
  };

  const handleKeyDown = (e) => {
    if (disabled) return;
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true);
      setHighlightedIndex(0);
      return;
    }
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      setQuery('');
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      const target = filtered[highlightedIndex];
      if (target) chooseOption(target);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <label
        htmlFor={id}
        className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
      >
        {label}
        {required ? ' *' : ''}
      </label>

      <div className="relative flex items-center">
        <MagnifyingGlass
          size={14}
          weight="bold"
          className="pointer-events-none absolute left-3 text-slate-400"
          aria-hidden="true"
        />
        <input
          id={id}
          name={`region-search-${id}`}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          autoComplete="new-password"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          disabled={disabled}
          required={required && !value}
          value={open ? query : selectedOption ? selectedOption.name : query}
          onFocus={() => {
            if (disabled) return;
            setOpen(true);
            setHighlightedIndex(0);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setHighlightedIndex(0);
            setOpen(true);
            if (value) onSelect('');
          }}
          onKeyDown={handleKeyDown}
          placeholder={selectedOption ? selectedOption.name : placeholder}
          className="w-full min-h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-8 pr-14 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 disabled:opacity-60"
        />
        <div className="absolute right-1.5 flex items-center gap-0.5">
          {!disabled && (selectedOption || query) && (
            <button
              type="button"
              onClick={() => {
                onSelect('');
                setQuery('');
                setHighlightedIndex(0);
                setOpen(true);
              }}
              aria-label={`Hapus pilihan ${label}`}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              <X size={12} weight="bold" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onClick={() => setOpen((prev) => !prev)}
            aria-label={`Buka daftar ${label}`}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer disabled:cursor-not-allowed"
          >
            <CaretDown size={13} weight="bold" className={open ? 'rotate-180 transition-transform' : 'transition-transform'} />
          </button>
        </div>
      </div>

      {open && !disabled && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-40 mt-1 w-full max-h-52 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1E222D] py-1 shadow-lg text-xs"
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-2.5 text-slate-400 dark:text-slate-500 text-center">
              {emptyText}
            </li>
          ) : (
            filtered.map((opt, idx) => {
              const isSelected = String(opt.id) === String(value);
              const isHighlighted = idx === highlightedIndex;
              return (
                <li
                  key={opt.id}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    chooseOption(opt);
                  }}
                  className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-rose-50 dark:bg-rose-950/40 text-[#C81E1E] dark:text-rose-300 font-semibold'
                      : isHighlighted
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <span className="truncate">{opt.name}</span>
                  {isSelected && <Check size={13} weight="bold" className="shrink-0" />}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}

export function IndonesianRegionFields({ provinceId, regencyId, onChange, required = true }) {
  const fieldId = useId();
  const [provinces, setProvinces] = useState([]);
  const [regencies, setRegencies] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .get('/clients/regions/provinces')
      .then((res) => {
        if (active) setProvinces(res.data?.items || []);
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.error?.message || 'Gagal memuat daftar provinsi.');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!provinceId) {
      setRegencies([]);
      return () => {
        active = false;
      };
    }
    api
      .get(`/clients/regions/provinces/${encodeURIComponent(provinceId)}/cities`)
      .then((res) => {
        if (active) {
          setRegencies(res.data?.items || []);
          setError('');
        }
      })
      .catch((err) => {
        if (active) {
          setRegencies([]);
          setError(err.response?.data?.error?.message || 'Gagal memuat daftar Kota/Kabupaten.');
        }
      });
    return () => {
      active = false;
    };
  }, [provinceId]);

  return (
    <>
      <SearchableRegionCombobox
        id={`${fieldId}-province`}
        label="Provinsi"
        options={provinces}
        value={provinceId || ''}
        onSelect={(nextProvinceId) => onChange(nextProvinceId, '')}
        placeholder="Cari atau pilih provinsi"
        emptyText="Provinsi tidak ditemukan"
        required={required}
      />
      <SearchableRegionCombobox
        id={`${fieldId}-regency`}
        label="Kota/Kabupaten"
        options={regencies}
        value={regencyId || ''}
        onSelect={(nextRegencyId) => onChange(provinceId || '', nextRegencyId)}
        placeholder={provinceId ? 'Cari atau pilih Kota/Kabupaten' : 'Pilih provinsi terlebih dahulu'}
        emptyText="Kota/Kabupaten tidak ditemukan"
        disabled={!provinceId}
        required={required}
      />
      {error && (
        <p role="alert" className="sm:col-span-2 text-[11px] text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}
    </>
  );
}

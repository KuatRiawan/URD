import { useEffect, useId, useState } from 'react';
import { api } from '../../../lib/api/axios.js';

export function IndonesianRegionFields({ provinceId, regencyId, onChange, required = true }) {
  const fieldId = useId();
  const [provinces, setProvinces] = useState([]);
  const [regencies, setRegencies] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/clients/regions/provinces')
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
    api.get(`/clients/regions/provinces/${encodeURIComponent(provinceId)}/cities`)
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
      <div>
        <label htmlFor={fieldId + "-province"} className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
          Provinsi{required ? ' *' : ''}
        </label>
        <select id={fieldId + "-province"}
          required={required}
          value={provinceId || ''}
          onChange={(e) => onChange(e.target.value, '')}
          className="w-full min-h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
        >
          <option value="">Pilih provinsi</option>
          {provinces.map((province) => (
            <option key={province.id} value={province.id}>{province.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={fieldId + "-regency"} className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
          Kota/Kabupaten{required ? ' *' : ''}
        </label>
        <select id={fieldId + "-regency"}
          required={required}
          disabled={!provinceId}
          value={regencyId || ''}
          onChange={(e) => onChange(provinceId || '', e.target.value)}
          className="w-full min-h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100 cursor-pointer disabled:opacity-60"
        >
          <option value="">{provinceId ? 'Pilih Kota/Kabupaten' : 'Pilih provinsi terlebih dahulu'}</option>
          {regencies.map((regency) => (
            <option key={regency.id} value={regency.id}>{regency.name}</option>
          ))}
        </select>
      </div>
      {error && <p role="alert" className="sm:col-span-2 text-[11px] text-rose-700 dark:text-rose-300">{error}</p>}
    </>
  );
}

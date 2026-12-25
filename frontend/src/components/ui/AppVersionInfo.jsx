import { useState } from 'react';
import { EnvelopeSimple } from '@phosphor-icons/react';
import { Modal } from './Modal.jsx';
import {
  APP_CHANGELOG,
  APP_DESCRIPTION,
  APP_NAME,
  APP_VERSION,
  DEVELOPER_CONTACT
} from '../../lib/constants/appMeta.js';

/**
 * Teks versi di footer. Saat diklik membuka dialog berisi deskripsi sistem,
 * changelog, dan kontak pengembang.
 */
export function AppVersionInfo({ className = '' }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`Informasi versi aplikasi ${APP_VERSION}`}
        className={`min-h-6 min-w-6 font-mono underline decoration-dotted underline-offset-2 hover:text-[#C81E1E] dark:hover:text-rose-400 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#C81E1E] rounded-xs ${className}`}
      >
        {APP_VERSION}
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`${APP_NAME} ${APP_VERSION}`}
        size="md"
      >
        <div className="space-y-5 text-xs text-[#1D1D1F] dark:text-[#F5F5F7]">
          <p className="leading-relaxed text-[#6E6E73] dark:text-[#98989D]">{APP_DESCRIPTION}</p>

          <section aria-label="Riwayat versi" className="space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#86868B]">
              Riwayat Versi
            </h3>
            {APP_CHANGELOG.map((entry) => (
              <div
                key={entry.version}
                className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold">{entry.version}</span>
                  <span className="text-[11px] text-[#86868B]">{entry.date}</span>
                </div>
                <ul className="list-disc pl-4 space-y-1 text-[#6E6E73] dark:text-[#98989D]">
                  {entry.changes.map((change) => (
                    <li key={change}>{change}</li>
                  ))}
                </ul>
              </div>
            ))}
          </section>

          <section aria-label="Kontak pengembang" className="space-y-1.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#86868B]">
              Kontak Pengembang
            </h3>
            <p className="text-[#6E6E73] dark:text-[#98989D]">
              Laporkan kendala atau usulan pengembangan kepada {DEVELOPER_CONTACT.label}.
            </p>
            <a
              href={`mailto:${DEVELOPER_CONTACT.email}`}
              className="inline-flex items-center gap-1.5 font-semibold text-[#C81E1E] dark:text-rose-400 hover:underline"
            >
              <EnvelopeSimple size={14} weight="bold" aria-hidden="true" />
              {DEVELOPER_CONTACT.email}
            </a>
          </section>
        </div>
      </Modal>
    </>
  );
}

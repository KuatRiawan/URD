import { useEffect, useState } from 'react';
import { BellRinging, X } from '@phosphor-icons/react';
import { api } from '../../lib/api/axios.js';
import { useToast } from '../ui/FeedbackProvider.jsx';
import {
  getNotificationPermission,
  isIosBrowserNeedingInstall,
  isPushSupported,
  subscribeDevicePush
} from '../../lib/utils/web-push.js';

const DISMISS_KEY = 'urd_push_prompt_dismissed';

export function PushOptInBanner() {
  const toast = useToast();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isPushSupported() || isIosBrowserNeedingInstall()) return;
    if (getNotificationPermission() !== 'default') return;
    try {
      if (localStorage.getItem(DISMISS_KEY) === '1') return;
    } catch {
      // ignore storage error
    }

    let active = true;
    api
      .get('/notifications/push/config')
      .then((res) => {
        if (active && res.data?.enabled) {
          setVisible(true);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage error
    }
  };

  const handleEnable = async () => {
    setBusy(true);
    try {
      await subscribeDevicePush(api);
      toast('Notifikasi perangkat berhasil diaktifkan.', 'success');
      dismiss();
    } catch (err) {
      toast(
        err?.response?.data?.error?.message || err?.message || 'Gagal mengaktifkan notifikasi perangkat.',
        'error'
      );
      if (getNotificationPermission() === 'denied') {
        dismiss();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-4 rounded-2xl border border-[#C81E1E]/20 bg-white dark:bg-[#151821] px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <span className="h-9 w-9 rounded-xl bg-[#C81E1E]/10 text-[#C81E1E] dark:text-rose-400 flex items-center justify-center shrink-0">
          <BellRinging size={18} weight="fill" />
        </span>
        <p className="text-xs sm:text-[13px] text-[#1D1D1F] dark:text-[#F5F5F7] leading-snug">
          <span className="font-semibold">Aktifkan notifikasi HP</span> agar penugasan baru, revisi LHPP, dan pengesahan langsung masuk ke perangkat Anda.
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
        <button
          type="button"
          disabled={busy}
          onClick={handleEnable}
          className="h-8 px-3.5 rounded-xl bg-[#C81E1E] hover:bg-[#AD1919] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
        >
          {busy ? 'Mengaktifkan...' : 'Aktifkan'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={dismiss}
          aria-label="Tutup pengingat notifikasi"
          className="h-8 w-8 inline-flex items-center justify-center rounded-xl text-[#86868B] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <X size={15} weight="bold" />
        </button>
      </div>
    </div>
  );
}

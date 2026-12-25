import { useEffect, useState } from 'react';
import { QrCode } from '@phosphor-icons/react';
import { api } from '../../../lib/api/axios.js';
import { Button } from '../../../components/ui/Button.jsx';

export function OpenWaSession() {
  const [show, setShow] = useState(false);
  const [retry, setRetry] = useState(0);
  const [session, setSession] = useState(null);

  useEffect(() => {
    if (!show) return undefined;
    const controller = new AbortController();
    let nextPoll;
    async function refresh() {
      try {
        const { data } = await api.get('/system-settings/openwa/session', {
          signal: controller.signal,
          timeout: 5000
        });
        if (controller.signal.aborted) return;
        setSession(data);
        if (!data.connected) nextPoll = setTimeout(refresh, 4000);
      } catch (error) {
        const data = error.response?.data;
        if (!controller.signal.aborted) setSession({
          unavailable: true,
          message: data?.code?.startsWith('OPENWA_') ? data.message : null
        });
      }
    }
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(nextPoll);
    };
  }, [show, retry]);

  const status = session?.connected
    ? 'WhatsApp terhubung'
    : session?.unavailable
      ? session.message || 'OpenWA belum dapat dijangkau. Periksa koneksi layanan lalu coba lagi.'
      : session?.qrImage
        ? 'Menunggu pemindaian QR'
        : 'Menunggu QR dari OpenWA';

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h5 className="text-sm font-semibold">Perangkat tertaut OpenWA</h5>
        <Button type="button" variant="secondary" size="xs" icon={QrCode} aria-expanded={show}
          onClick={() => { setSession(null); setShow(!show); }}>
          {show ? 'Tutup penautan' : 'Lihat status dan QR'}
        </Button>
      </div>
      {show && (
        <>
          <p role="status" className="font-medium">{status}</p>
          {session?.unavailable && (
            <Button type="button" variant="secondary" onClick={() => {
              setSession(null);
              setRetry(value => value + 1);
            }}>
              Coba lagi
            </Button>
          )}
          {session?.qrImage && !session.connected && (
            <div className="space-y-2">
              <p>Buka WhatsApp di ponsel, pilih Perangkat Tertaut, lalu pindai QR.</p>
              <img src={session.qrImage} alt="Kode QR penautan WhatsApp OpenWA"
                width={320} height={320} className="mx-auto h-auto w-full max-w-64 rounded-lg bg-white" />
            </div>
          )}
        </>
      )}
    </section>
  );
}

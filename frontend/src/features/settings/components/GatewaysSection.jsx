import { useRef, useState } from 'react';
import {
  Bell,
  CheckCircle,
  Eye,
  EyeSlash,
  FloppyDisk,
  PaperPlaneTilt,
  WarningCircle,
  WhatsappLogo
} from '@phosphor-icons/react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/Card.jsx';
import { OpenWaSession } from './OpenWaSession.jsx';
import { Button } from '../../../components/ui/Button.jsx';

const WA_OPERATIONAL_EVENTS = [
  {
    key: 'assignment',
    title: 'Penugasan & Perubahan Jadwal Inspector',
    desc: 'Kirim WA ke Inspector saat ditugaskan pada Booking/unit baru, diganti, atau jadwal diubah.'
  },
  {
    key: 'order',
    title: 'Booking Pemeriksaan Baru Masuk',
    desc: 'Kirim WA ke Admin Kantor saat Marketing mendaftarkan Booking baru.'
  },
  {
    key: 'lhpp_review',
    title: 'LHPP Menunggu Review Admin / Pengesahan AK3',
    desc: 'Kirim WA ke Admin Kantor saat LHPP dikirim Inspector, dan ke Ahli K3 Spesialis saat diteruskan untuk pengesahan.'
  },
  {
    key: 'lhpp_revision',
    title: 'LHPP / Inspeksi Dikembalikan untuk Revisi',
    desc: 'Kirim WA ke Inspector saat Admin Kantor atau Ahli K3 mengembalikan dokumen dengan catatan perbaikan.'
  },
  {
    key: 'lhpp_approved',
    title: 'LHPP Disahkan & BAP Final',
    desc: 'Kirim WA ke Admin Kantor / Marketing saat LHPP resmi disahkan AK3 atau BAP selesai difinalisasi.'
  },
  {
    key: 'issues',
    title: 'Kendala Operasional Lapangan',
    desc: 'Kirim WA ke Admin Kantor atau pelapor saat ada laporan maupun pembaruan kendala lapangan.'
  }
];

export function GatewaysSection({
  waForm,
  setWaForm,
  smtpForm,
  setSmtpForm,
  handleSaveGateway,
  waNotifForm,
  setWaNotifForm,
  handleSaveWaNotifications,
  savingKey,
  handleTestWhatsApp,
  handleTestEmail,
  testingConnection
}) {
  const [showWaKey, setShowWaKey] = useState(false);
  const [showSmtpPass, setShowSmtpPass] = useState(false);
  const [smtpTestRecipient, setSmtpTestRecipient] = useState('');
  const smtpRecipientInput = useRef(null);

  const provider = String(waForm.provider || 'OPENWA').trim().toUpperCase();
  const isOpenWa = provider === 'OPENWA';
  const isWaba = provider === 'WABA';
  const fieldClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800';
  const isWaConfigured = Boolean(waForm.has_secret || (waForm.api_key && String(waForm.api_key).trim()));
  const isSmtpConfigured = Boolean(smtpForm.has_secret || (smtpForm.pass && String(smtpForm.pass).trim()));

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Bell size={20} className="text-[#C81E1E]" weight="bold" />
          <CardTitle>Gateway Notifikasi</CardTitle>
        </div>
        <CardDescription>
          Kelola WhatsApp dan email untuk pengingat Suket K3 dan notifikasi operasional.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-5 text-xs xl:grid-cols-2">
            {/* 1. WhatsApp Gateway Card */}
            <form onSubmit={(event) => handleSaveGateway(event, 'whatsapp')} className="p-4.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-850/40 space-y-3.5">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-200 dark:border-emerald-800">
                    <WhatsappLogo size={18} weight="bold" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 dark:text-slate-100">
                      WhatsApp Gateway API
                    </h4>
                    {!isOpenWa && <span
                      className={`text-[10px] font-bold inline-flex items-center gap-1 ${
                        isWaConfigured
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {isWaConfigured ? (
                        <>
                          <CheckCircle size={12} weight="fill" />
                          <span>Token API Tersimpan</span>
                        </>
                      ) : (
                        <>
                          <WarningCircle size={12} weight="fill" />
                          <span>Token Belum Dikonfigurasi</span>
                        </>
                      )}
                    </span>}
                  </div>
                </div>

                <Button
                  type="button"
                  size="xs"
                  variant="secondary"
                  loading={testingConnection === 'whatsapp'}
                  onClick={handleTestWhatsApp}
                  icon={PaperPlaneTilt}
                >
                  Kirim Pesan Uji
                </Button>
              </div>

              <div>
                <label htmlFor="wa-provider" className="mb-1 block font-bold">Provider WhatsApp</label>
                <select id="wa-provider" value={provider} className={fieldClass} onChange={(event) => {
                  const next = event.target.value;
                  setWaForm({
                    ...waForm,
                    provider: next,
                    api_key: '',
                    has_secret: false,
                    graph_version: waForm.graph_version || 'v22.0'
                  });
                }}>
                  {!isOpenWa && !isWaba && <option value={provider}>{provider} (tersimpan)</option>}
                  <option value="OPENWA">OpenWA (Perangkat Tertaut / QR)</option>
                  <option value="WABA">WABA Resmi (Meta Cloud API)</option>
                </select>
              </div>

              {isOpenWa && <OpenWaSession />}
              {isWaba && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 font-bold">
                    <span>Phone Number ID</span>
                    <input required inputMode="numeric" pattern="[0-9]{5,30}" className={fieldClass}
                      value={waForm.phone_number_id || ''}
                      onChange={(event) => setWaForm({ ...waForm, phone_number_id: event.target.value })} />
                  </label>
                  <label className="space-y-1 font-bold">
                    <span>Versi Graph API</span>
                    <input required className={fieldClass} pattern="v[0-9]{1,2}\.0"
                      value={waForm.graph_version || 'v22.0'}
                      onChange={(event) => setWaForm({ ...waForm, graph_version: event.target.value })} />
                  </label>
                  <p className="text-slate-600 dark:text-slate-300 sm:col-span-2">
                    Pesan uji memakai template hello_world dari Meta. Pesan teks operasional memerlukan sesi percakapan yang aktif.
                  </p>
                </div>
              )}

              {isWaba && (
              <div>
                <label htmlFor="waform-api_key" className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Token Akses Meta
                </label>
                <div className="relative">
                  <input id="waform-api_key"
                    type={showWaKey ? 'text' : 'password'}
                    value={waForm.api_key}
                    onChange={(e) => setWaForm({ ...waForm, api_key: e.target.value })}
                    placeholder="Masukkan token API gateway..."
                    className="w-full px-3 pr-10 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-mono focus:border-[#C81E1E] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowWaKey(!showWaKey)}
                    aria-label={showWaKey ? 'Sembunyikan API Key' : 'Tampilkan API Key'}
                    className="absolute right-0 top-1/2 -translate-y-1/2 grid size-11 sm:size-9 place-items-center text-slate-500 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showWaKey ? <EyeSlash size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <span className="text-[10px] text-slate-400 mt-1 block">
                  Kredensial yang tersimpan ditampilkan tersembunyi (••••••••) demi keamanan. Biarkan tetap tersembunyi bila tidak ingin mengganti token.
                </span>
              </div>

              )}
              <div>
                <label htmlFor="waform-sender_number" className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nomor WhatsApp penerima pesan uji
                </label>
                <input id="waform-sender_number"
                  type="text"
                  value={waForm.sender_number}
                  onChange={(e) => setWaForm({ ...waForm, sender_number: e.target.value })}
                  placeholder="Contoh: 081284567890"
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-mono focus:border-[#C81E1E] focus:outline-none"
                />
              </div>
              <div className="flex justify-end pt-2">
                <Button type="submit" size="md" loading={savingKey === 'whatsapp'} disabled={Boolean(savingKey)} icon={FloppyDisk}>
                  Simpan WhatsApp
                </Button>
              </div>
            </form>

            {/* 2. SMTP Email Card */}
            <form onSubmit={(event) => handleSaveGateway(event, 'smtp')} className="p-4.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-850/40 space-y-3.5">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200 dark:border-blue-800">
                    <Bell size={18} weight="bold" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 dark:text-slate-100">
                      Server SMTP Email Kantor
                    </h4>
                    <span
                      className={`text-[10px] font-bold inline-flex items-center gap-1 ${
                        isSmtpConfigured
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {isSmtpConfigured ? (
                        <>
                          <CheckCircle size={12} weight="fill" />
                          <span>Sandi SMTP Tersimpan</span>
                        </>
                      ) : (
                        <>
                          <WarningCircle size={12} weight="fill" />
                          <span>Sandi Belum Dikonfigurasi</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>

                <Button
                  type="button"
                  size="xs"
                  variant="secondary"
                  loading={testingConnection === 'email'}
                  disabled={Boolean(testingConnection)}
                  onClick={() => handleTestEmail()}
                  icon={PaperPlaneTilt}
                >
                  Uji Koneksi
                </Button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label htmlFor="smtpform-host" className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Host Server SMTP *
                  </label>
                  <input id="smtpform-host"
                    type="text"
                    required
                    value={smtpForm.host}
                    onChange={(e) => setSmtpForm({ ...smtpForm, host: e.target.value })}
                    placeholder="smtp.gmail.com"
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-mono focus:border-[#C81E1E] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="smtpform-port" className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Port *
                  </label>
                  <input id="smtpform-port"
                    type="number"
                    required
                    value={smtpForm.port}
                    onChange={(e) => setSmtpForm({ ...smtpForm, port: Number(e.target.value) })}
                    placeholder="587"
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-mono focus:border-[#C81E1E] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="smtpform-user" className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Username / Email Autentikasi *
                </label>
                <input id="smtpform-user"
                  type="text"
                  required
                  value={smtpForm.user}
                  onChange={(e) => setSmtpForm({ ...smtpForm, user: e.target.value })}
                  placeholder="notifikasi@upayariksadaya.com"
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-mono focus:border-[#C81E1E] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="smtpform-pass" className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Password / App Password SMTP
                </label>
                <div className="relative">
                  <input id="smtpform-pass"
                    type={showSmtpPass ? 'text' : 'password'}
                    value={smtpForm.pass}
                    onChange={(e) => setSmtpForm({ ...smtpForm, pass: e.target.value })}
                    placeholder="••••••••••••"
                    className="w-full px-3 pr-10 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-mono focus:border-[#C81E1E] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSmtpPass(!showSmtpPass)}
                    aria-label={showSmtpPass ? 'Sembunyikan sandi SMTP' : 'Tampilkan sandi SMTP'}
                    className="absolute right-0 top-1/2 -translate-y-1/2 grid size-11 sm:size-9 place-items-center text-slate-500 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showSmtpPass ? <EyeSlash size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <span className="text-[10px] text-slate-400 mt-1 block">
                  Sandi SMTP dilindungi dari eksposur API. Isi hanya bila ingin memperbarui sandi baru.
                </span>
              </div>

              <div>
                <label htmlFor="smtpform-from" className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nama & Email Pengirim (From Header) *
                </label>
                <input id="smtpform-from"
                  type="text"
                  required
                  value={smtpForm.from}
                  onChange={(e) => setSmtpForm({ ...smtpForm, from: e.target.value })}
                  placeholder="URD Operasional <notifikasi@upayariksadaya.com>"
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 focus:border-[#C81E1E] focus:outline-none"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="smtp-test-recipient" className="block font-bold">Email penerima uji</label>
                <input
                  ref={smtpRecipientInput}
                  id="smtp-test-recipient"
                  type="email"
                  maxLength={254}
                  placeholder="nama@contoh.com"
                  value={smtpTestRecipient}
                  onChange={(event) => setSmtpTestRecipient(event.target.value)}
                  className={fieldClass}
                />
                <Button type="button" size="sm" variant="secondary" icon={PaperPlaneTilt}
                  loading={testingConnection === 'email-send'}
                  disabled={!smtpTestRecipient.trim() || Boolean(testingConnection)}
                  onClick={() => {
                    if (smtpRecipientInput.current?.reportValidity()) handleTestEmail(smtpTestRecipient.trim());
                  }}>
                  Kirim Email Uji
                </Button>
              </div>
              <div className="flex justify-end pt-2">
                <Button type="submit" size="md" loading={savingKey === 'smtp'} disabled={Boolean(savingKey)} icon={FloppyDisk}>
                  Simpan SMTP
                </Button>
              </div>
            </form>
        </div>

        {/* 3. Pengaturan Notifikasi WhatsApp Operasional (ON/OFF per peristiwa) */}
        {waNotifForm && setWaNotifForm && handleSaveWaNotifications && (
          <form
            onSubmit={handleSaveWaNotifications}
            className="mt-5 p-4.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-850/40 space-y-4 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-slate-900 dark:text-slate-100">
                    Notifikasi WhatsApp Operasional Otomatis
                  </h4>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      waNotifForm.enabled
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {waNotifForm.enabled ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Kirim pesan WhatsApp otomatis ke nomor HP yang terdaftar pada profil masing-masing pengguna (Inspector, Admin, AK3, Marketing).
                </p>
              </div>

              <label className="inline-flex min-h-11 items-center gap-2 cursor-pointer select-none font-bold text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={Boolean(waNotifForm.enabled)}
                  onChange={(e) => setWaNotifForm({ ...waNotifForm, enabled: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-[#C81E1E] focus:ring-[#C81E1E] cursor-pointer"
                />
                <span>{waNotifForm.enabled ? 'Aktif' : 'Nonaktif'}</span>
              </label>
            </div>

            <div className={`grid grid-cols-1 md:grid-cols-2 gap-3 ${!waNotifForm.enabled ? 'opacity-55' : ''}`}>
              {WA_OPERATIONAL_EVENTS.map((ev) => {
                const checked = waNotifForm.events?.[ev.key] !== false;
                return (
                  <label
                    key={ev.key}
                    className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/60 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      disabled={!waNotifForm.enabled}
                      checked={checked}
                      onChange={(e) =>
                        setWaNotifForm({
                          ...waNotifForm,
                          events: { ...(waNotifForm.events || {}), [ev.key]: e.target.checked }
                        })
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#C81E1E] focus:ring-[#C81E1E] cursor-pointer disabled:cursor-not-allowed"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 dark:text-slate-100">{ev.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {ev.desc}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="submit"
                size="md"
                loading={savingKey === 'whatsapp_notifications'}
                disabled={Boolean(savingKey)}
                icon={FloppyDisk}
              >
                Simpan Pengaturan Notifikasi
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

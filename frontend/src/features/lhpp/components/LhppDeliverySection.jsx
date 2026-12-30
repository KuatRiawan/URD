import { Truck } from '@phosphor-icons/react';
import { Button } from '../../../components/ui/Button.jsx';
import { formatDateTime } from '../../../lib/utils/format.js';

const DELIVERY_CHANNEL_LABELS = {
  EMAIL: 'Email',
  SERAH_TERIMA_LANGSUNG: 'Serah Terima Langsung',
  KURIR: 'Ekspedisi / Kurir',
  WHATSAPP: 'WhatsApp'
};

const FIELD_CLASS =
  'w-full h-11 sm:h-9.5 px-3 text-xs rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-hidden focus:border-[#C81E1E] transition-colors';

export function LhppDeliverySection({
  detailLhpp,
  canDeliver,
  deliveryForm,
  setDeliveryForm,
  submitting,
  handleRecordDelivery
}) {
  return (
    <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] p-4 sm:p-5 space-y-3 bg-white dark:bg-[#151821] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
        <Truck size={16} />
        <span>
          Riwayat Pengiriman LHPP ({(detailLhpp.deliveries || []).length})
        </span>
      </h4>
      {(detailLhpp.deliveries || []).length > 0 && (
        <div className="space-y-1.5">
          {detailLhpp.deliveries.map((del) => (
            <div
              key={del.id}
              className="text-xs bg-[#F5F5F7]/70 dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] rounded-xl px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-slate-800 dark:text-slate-200"
            >
              <span className="min-w-0 break-words">
                <strong>{DELIVERY_CHANNEL_LABELS[del.channel] || del.channel}</strong> kepada <strong>{del.recipient_name}</strong>{' '}
                {del.recipient_email ? `(${del.recipient_email})` : ''}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">{formatDateTime(del.delivered_at)}</span>
            </div>
          ))}
        </div>
      )}
      {canDeliver && (
        <form
          onSubmit={handleRecordDelivery}
          className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1"
        >
          <select
            value={deliveryForm.channel}
            onChange={(e) =>
              setDeliveryForm((prev) => ({ ...prev, channel: e.target.value }))
            }
            className={FIELD_CLASS}
          >
            <option value="EMAIL">Email</option>
            <option value="SERAH_TERIMA_LANGSUNG">Serah Terima Langsung</option>
            <option value="KURIR">Ekspedisi / Kurir</option>
            <option value="WHATSAPP">WhatsApp</option>
          </select>
          <input
            type="text"
            required
            value={deliveryForm.recipientName}
            onChange={(e) =>
              setDeliveryForm((prev) => ({ ...prev, recipientName: e.target.value }))
            }
            placeholder="Nama penerima di klien..."
            className={FIELD_CLASS}
          />
          <input
            type="email"
            value={deliveryForm.recipientEmail}
            onChange={(e) =>
              setDeliveryForm((prev) => ({ ...prev, recipientEmail: e.target.value }))
            }
            placeholder="Email penerima..."
            className={FIELD_CLASS}
          />
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={submitting}
            loading={submitting}
            className="w-full sm:w-auto"
          >
            Catat Pengiriman
          </Button>
        </form>
      )}
    </div>
  );
}


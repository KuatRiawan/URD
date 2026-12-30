import {
  CheckCircle,
  EnvelopeSimple,
  Eye,
  PaperPlaneTilt,
  Printer,
  ShieldCheck,
  Wallet
} from '@phosphor-icons/react';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import {
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TableWrapper
} from '../../../components/ui/TableWrapper.jsx';
import { formatBookingRef, formatDate } from '../../../lib/utils/format.js';

const PROCESS_TONE = {
  green: 'success',
  yellow: 'warning',
  red: 'danger',
  neutral: 'neutral'
};

const SELECTABLE_STAGES = new Set(['SIAP_AJUKAN', 'BELUM_BAYAR', 'SIAP_KIRIM']);

function formatExpiryMeta(item) {
  if (item.suket_status !== 'TERBIT' || !item.valid_until) return null;
  const days = item.days_remaining;
  if (days !== null && days !== undefined && days < 0) {
    return {
      tone: 'danger',
      label: `Kedaluwarsa ${Math.abs(days)} hr`
    };
  }
  if (days !== null && days !== undefined && days <= 30) {
    return {
      tone: 'warning',
      label: `Segera habis · ${days} hr`
    };
  }
  return {
    tone: 'success',
    label: days !== null && days !== undefined ? `Aktif · ${days} hr` : 'Aktif'
  };
}

function formatReminderLine(item) {
  if (item.suket_status !== 'TERBIT' || !item.valid_until) return null;
  if (item.last_reminder_stage) {
    const channelLabel = item.last_reminder_channel === 'WHATSAPP' ? 'WA' : 'Email';
    const stageLabel = String(item.last_reminder_stage).replace(/^H/, 'H-');
    return {
      tone: 'info',
      text: `${channelLabel} ${stageLabel} terkirim`
    };
  }
  if (!item.client_email) {
    return {
      tone: 'warning',
      text: 'Email klien belum diisi'
    };
  }
  return {
    tone: 'muted',
    text: 'Pengingat email aktif'
  };
}

function PaymentBadge({ status, date }) {
  const isPaid = status === 'SUDAH_DIBAYAR';
  return (
    <div className="space-y-0.5">
      <Badge tone={isPaid ? 'success' : 'warning'}>
        {isPaid ? 'Sudah Dibayar' : 'Belum Bayar'}
      </Badge>
      {isPaid && date && (
        <div className="text-[11px] text-slate-500 dark:text-slate-400">
          Bayar: {formatDate(date)}
        </div>
      )}
    </div>
  );
}

export function SuketWorkflowTable({
  items,
  canManage,
  selectedKeys,
  onToggleSelect,
  onToggleSelectAllVisible,
  onSubmitDinas,
  onRecordIssued,
  onMarkPayment,
  onDeliverClient,
  onOpenDetail,
  onPrintLhpp,
  onPrintBast
}) {
  const selectableRows = items.filter((item) => canManage && SELECTABLE_STAGES.has(item.stage));
  const allVisibleSelected =
    selectableRows.length > 0 && selectableRows.every((item) => selectedKeys.has(item.row_key));

  const renderPrimaryAction = (item, mobile = false) => {
    const btnSize = 'sm';
    const baseClass = mobile ? 'flex-1' : '';

    if (!canManage) {
      return (
        <div className={`flex flex-wrap items-center gap-1.5 ${mobile ? 'w-full' : 'justify-end'}`}>
          {item.order_id && (item.stage === 'SIAP_KIRIM' || item.stage === 'TERKIRIM') && (
            <Button
              type="button"
              variant="secondary"
              size={btnSize}
              touchFriendly={mobile}
              icon={Printer}
              onClick={() => onPrintBast(item)}
              className={mobile ? 'flex-1' : ''}
            >
              BAST
            </Button>
          )}
          {item.suket_id && (
            <Button
              type="button"
              variant="secondary"
              size={btnSize}
              touchFriendly={mobile}
              icon={Eye}
              onClick={() => onOpenDetail(item.suket_id)}
              className={mobile ? 'flex-1' : ''}
            >
              Detail
            </Button>
          )}
        </div>
      );
    }

    if (item.stage === 'SIAP_AJUKAN') {
      return (
        <div className={`flex flex-wrap items-center gap-1.5 ${mobile ? 'w-full' : 'justify-end'}`}>
          {item.lhpp_id && (
            <Button
              type="button"
              variant="secondary"
              size={btnSize}
              touchFriendly={mobile}
              icon={Printer}
              title="Pratinjau / Cetak LHPP"
              aria-label="Cetak LHPP"
              onClick={() => onPrintLhpp(item)}
            />
          )}
          <Button
            type="button"
            variant="primary"
            size={btnSize}
            touchFriendly={mobile}
            icon={PaperPlaneTilt}
            onClick={() => onSubmitDinas(item)}
            className={baseClass}
          >
            Catat Ajukan
          </Button>
        </div>
      );
    }

    if (item.stage === 'PROSES_DISNAKER') {
      return (
        <div className={`flex flex-wrap items-center gap-1.5 ${mobile ? 'w-full' : 'justify-end'}`}>
          {item.suket_id && (
            <Button
              type="button"
              variant="secondary"
              size={btnSize}
              touchFriendly={mobile}
              icon={Eye}
              title="Detail"
              aria-label="Detail Suket"
              onClick={() => onOpenDetail(item.suket_id)}
            />
          )}
          <Button
            type="button"
            variant="primary"
            size={btnSize}
            touchFriendly={mobile}
            icon={ShieldCheck}
            onClick={() => onRecordIssued(item)}
            className={baseClass}
          >
            Catat Terbit
          </Button>
        </div>
      );
    }

    if (item.stage === 'BELUM_BAYAR') {
      return (
        <div className={`flex flex-wrap items-center gap-1.5 ${mobile ? 'w-full' : 'justify-end'}`}>
          {item.suket_id && (
            <Button
              type="button"
              variant="secondary"
              size={btnSize}
              touchFriendly={mobile}
              icon={Eye}
              title="Detail"
              aria-label="Detail Suket"
              onClick={() => onOpenDetail(item.suket_id)}
            />
          )}
          <Button
            type="button"
            variant="primary"
            size={btnSize}
            touchFriendly={mobile}
            icon={Wallet}
            onClick={() => onMarkPayment(item, 'SUDAH_DIBAYAR')}
            className={baseClass}
          >
            Sudah Dibayar
          </Button>
        </div>
      );
    }

    if (item.stage === 'SIAP_KIRIM') {
      return (
        <div className={`flex flex-wrap items-center gap-1.5 ${mobile ? 'w-full' : 'justify-end'}`}>
          {item.order_id && (
            <Button
              type="button"
              variant="secondary"
              size={btnSize}
              touchFriendly={mobile}
              icon={Printer}
              title="Cetak BAST"
              aria-label="Cetak BAST"
              onClick={() => onPrintBast(item)}
            />
          )}
          {item.suket_id && (
            <Button
              type="button"
              variant="secondary"
              size={btnSize}
              touchFriendly={mobile}
              icon={Eye}
              title="Detail"
              aria-label="Detail Suket"
              onClick={() => onOpenDetail(item.suket_id)}
            />
          )}
          <Button
            type="button"
            variant="primary"
            size={btnSize}
            touchFriendly={mobile}
            icon={CheckCircle}
            onClick={() => onDeliverClient(item)}
            className={baseClass}
          >
            Catat Kirim
          </Button>
        </div>
      );
    }

    return (
      <div className={`flex flex-wrap items-center gap-1.5 ${mobile ? 'w-full' : 'justify-end'}`}>
        {item.order_id && (
          <Button
            type="button"
            variant="secondary"
            size={btnSize}
            touchFriendly={mobile}
            icon={Printer}
            onClick={() => onPrintBast(item)}
            className={mobile ? 'flex-1' : ''}
          >
            Cetak BAST
          </Button>
        )}
        {item.suket_id && (
          <Button
            type="button"
            variant="secondary"
            size={btnSize}
            touchFriendly={mobile}
            icon={Eye}
            onClick={() => onOpenDetail(item.suket_id)}
            className={mobile ? 'flex-1' : ''}
          >
            Detail
          </Button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Tampilan Mobile */}
      <div className="sm:hidden space-y-3">
        {items.map((item) => {
          const selectable = canManage && SELECTABLE_STAGES.has(item.stage);
          const expiry = formatExpiryMeta(item);
          const reminder = formatReminderLine(item);
          const isSelected = selectedKeys.has(item.row_key);

          return (
            <article
              key={item.row_key}
              className={`rounded-2xl border p-4 space-y-3 bg-white dark:bg-[#151821] shadow-xs transition-colors ${
                isSelected
                  ? 'border-[#C81E1E] ring-1 ring-[#C81E1E]/25'
                  : expiry?.tone === 'danger'
                    ? 'border-slate-200 dark:border-slate-800 border-l-4 border-l-[#C81E1E]'
                    : item.stage === 'BELUM_BAYAR' || expiry?.tone === 'warning'
                      ? 'border-slate-200 dark:border-slate-800 border-l-4 border-l-amber-500'
                      : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-start gap-2.5 min-w-0">
                  {selectable && (
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onToggleSelect(item)}
                      aria-label={`Pilih ${item.object_name} ${item.client_name}`}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-[#C81E1E] focus:ring-[#C81E1E]"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {item.client_name}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                      {item.object_name} · SN: {item.serial_number || '-'}
                    </p>
                    <p className="whitespace-normal [overflow-wrap:anywhere] text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {formatBookingRef(item.po_number, item.order_no)}
                    </p>
                  </div>
                </div>
                {item.suket_status === 'TERBIT' ? (
                  <PaymentBadge status={item.payment_status} />
                ) : (
                  <Badge tone={item.stage === 'PROSES_DISNAKER' ? 'info' : 'neutral'}>
                    {item.stage === 'PROSES_DISNAKER' ? 'Proses Disnaker' : 'Siap Ajukan'}
                  </Badge>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 block">
                    LHPP Sah
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {item.lhpp_approved_at ? formatDate(item.lhpp_approved_at) : '-'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 block">
                    Diajukan Disnaker
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {item.submitted_date ? formatDate(item.submitted_date) : 'Belum diajukan'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 block">
                    Suket Terbit
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                    {item.issued_date ? formatDate(item.issued_date) : '-'}
                  </span>
                  {item.suket_no && (
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all">
                      {item.suket_no}
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 block">
                    Kirim Klien
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {item.distributed_date
                      ? formatDate(item.distributed_date)
                      : item.stage === 'SIAP_KIRIM'
                        ? 'Siap dikirim'
                        : item.stage === 'BELUM_BAYAR'
                          ? 'Menunggu pembayaran'
                          : '-'}
                  </span>
                </div>
              </div>

              {(expiry || reminder) && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {expiry && (
                    <div className="flex items-center gap-2">
                      <Badge tone={expiry.tone}>{expiry.label}</Badge>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        s/d {formatDate(item.valid_until)}
                      </span>
                    </div>
                  )}
                  {reminder && (
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                        reminder.tone === 'info'
                          ? 'text-blue-700 dark:text-blue-300'
                          : reminder.tone === 'warning'
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <EnvelopeSimple size={13} />
                      {reminder.text}
                    </span>
                  )}
                </div>
              )}

              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800">
                {renderPrimaryAction(item, true)}
              </div>
            </article>
          );
        })}
      </div>

      {/* Tampilan Desktop & Tablet: 6 Kolom Bersih */}
      <div className="hidden sm:block">
        <TableWrapper>
          <TableHead>
            <tr>
              <TableCell isHeader>
                <div className="flex items-center gap-2.5">
                  {canManage && selectableRows.length > 0 && (
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={onToggleSelectAllVisible}
                      aria-label="Pilih semua baris yang dapat diproses"
                      className="h-4 w-4 rounded border-slate-300 text-[#C81E1E] focus:ring-[#C81E1E] cursor-pointer"
                    />
                  )}
                  <span>Klien &amp; Unit</span>
                </div>
              </TableCell>
              <TableCell isHeader>LHPP Sah</TableCell>
              <TableCell isHeader>Disnaker</TableCell>
              <TableCell isHeader>Suket &amp; Masa Berlaku</TableCell>
              <TableCell isHeader>Pembayaran &amp; Kirim</TableCell>
              <TableCell isHeader align="right">Aksi</TableCell>
            </tr>
          </TableHead>
          <TableBody>
            {items.map((item) => {
              const selectable = canManage && SELECTABLE_STAGES.has(item.stage);
              const isSelected = selectedKeys.has(item.row_key);
              const expiry = formatExpiryMeta(item);
              const reminder = formatReminderLine(item);

              return (
                <TableRow
                  key={item.row_key}
                  className={
                    isSelected
                      ? 'bg-rose-50/60 dark:bg-rose-950/20'
                      : expiry?.tone === 'danger'
                        ? 'bg-rose-50/35 dark:bg-rose-950/15'
                        : ''
                  }
                >
                  {/* 1. Klien & Unit */}
                  <TableCell className="text-xs max-w-[260px]">
                    <div className="flex items-start gap-2.5">
                      {canManage && (
                        <div className="w-4 pt-0.5 shrink-0">
                          {selectable && (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => onToggleSelect(item)}
                              aria-label={`Pilih ${item.object_name} ${item.client_name}`}
                              className="h-4 w-4 rounded border-slate-300 text-[#C81E1E] focus:ring-[#C81E1E] cursor-pointer"
                            />
                          )}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                          {item.client_name}
                        </div>
                        <div className="text-slate-700 dark:text-slate-300 truncate">
                          {item.object_name} · <span className="font-mono text-[11px]">{item.serial_number || '-'}</span>
                        </div>
                        <div className="whitespace-normal [overflow-wrap:anywhere] text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {formatBookingRef(item.po_number, item.order_no)}
                        </div>
                      </div>
                    </div>
                  </TableCell>

                  {/* 2. LHPP Sah */}
                  <TableCell className="text-xs whitespace-nowrap">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      {item.lhpp_approved_at ? formatDate(item.lhpp_approved_at) : '-'}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {item.lhpp_no || 'Suket Manual'}
                    </div>
                  </TableCell>

                  {/* 3. Disnaker */}
                  <TableCell className="text-xs whitespace-nowrap">
                    {item.submitted_date ? (
                      <div className="space-y-1">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {formatDate(item.submitted_date)}
                        </div>
                        {item.stage === 'PROSES_DISNAKER' && item.processDuration?.days != null && (
                          <Badge tone={PROCESS_TONE[item.processDuration.color] || 'neutral'}>
                            {item.processDuration.days} hari
                          </Badge>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">Belum diajukan</span>
                    )}
                  </TableCell>

                  {/* 4. Suket & Masa Berlaku */}
                  <TableCell className="text-xs">
                    {item.suket_status === 'TERBIT' ? (
                      <div className="space-y-1">
                        <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {item.suket_no || '-'}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          Terbit {formatDate(item.issued_date)} · s/d {formatDate(item.valid_until)}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {expiry && <Badge tone={expiry.tone}>{expiry.label}</Badge>}
                          {reminder && (
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                                reminder.tone === 'info'
                                  ? 'text-blue-700 dark:text-blue-300'
                                  : reminder.tone === 'warning'
                                    ? 'text-amber-700 dark:text-amber-300'
                                    : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              <EnvelopeSimple size={12} />
                              {reminder.text}
                            </span>
                          )}
                        </div>
                      </div>
                    ) : item.stage === 'PROSES_DISNAKER' ? (
                      <Badge tone="info">Menunggu Terbit</Badge>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">-</span>
                    )}
                  </TableCell>

                  {/* 5. Pembayaran & Kirim */}
                  <TableCell className="text-xs whitespace-nowrap">
                    {item.suket_status === 'TERBIT' ? (
                      <div className="space-y-1">
                        <PaymentBadge status={item.payment_status} date={item.payment_date} />
                        <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          {item.stage === 'TERKIRIM'
                            ? `Terkirim · ${item.distributed_date ? formatDate(item.distributed_date) : '-'}`
                            : item.stage === 'SIAP_KIRIM'
                              ? 'Siap dikirim ke klien'
                              : 'Terkirim setelah dibayar'}
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">-</span>
                    )}
                  </TableCell>

                  {/* 6. Aksi */}
                  <TableCell align="right" className="whitespace-nowrap">
                    {renderPrimaryAction(item, false)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </TableWrapper>
      </div>
    </div>
  );
}

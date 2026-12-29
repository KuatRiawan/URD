import { useState } from 'react';
import { DownloadSimple, Printer, IdentificationCard, ArrowsLeftRight } from '@phosphor-icons/react';
import urdLogo from '../../../assets/logo-urd.png';
import { Button } from '../../../components/ui/Button.jsx';
import { useToast } from '../../../components/ui/FeedbackProvider.jsx';
import { ROLE_LABELS } from '../../../lib/utils/format.js';

const URD_OFFICE = {
  address: 'Jl. Pondasi No. 50B RT. 003 RW. 002, Kel. Kayu Putih, Kec. Pulo Gadung, Jakarta Timur 13210',
  phone: '(021) 489 1409',
  email: 'urd@upayariksadaya.com',
  website: 'upayariksadaya.com'
};

const ROLE_DIVISIONS = {
  ADMIN_SISTEM: 'Sistem & Teknologi Informasi',
  ADMIN_KANTOR: 'Operasional & Administrasi',
  AHLI_K3: 'Teknis & Riksa Uji K3',
  INSPECTOR: 'Inspeksi Lapangan K3',
  PIMPINAN: 'Manajemen & Direksi',
  MANAGER: 'Manajemen Operasional',
  MARKETING: 'Komersial & Marketing'
};

function getEmployeeCode(user, meData) {
  const manual = (
    meData?.employeeId ||
    user?.employeeId ||
    meData?.inspector?.employeeNo ||
    user?.employeeNo ||
    ''
  ).trim();
  return manual || 'Belum ditetapkan';
}

function getInitials(name) {
  return (
    name
      ?.split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0])
      .join('')
      .toUpperCase() || 'U'
  );
}

function getBarcodeBars(code) {
  const str = String(code || 'URD-2026-000000');
  const bars = [];
  for (let i = 0; i < str.length; i += 1) {
    const ch = str.charCodeAt(i);
    bars.push((ch % 3) + 1, ((ch >> 2) % 2) + 1, ((ch >> 4) % 3) + 1);
  }
  return bars;
}

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 2) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  let line = '';
  let currentY = y;
  let linesDrawn = 0;

  for (let i = 0; i < words.length; i += 1) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      linesDrawn += 1;
      if (linesDrawn >= maxLines) {
        let truncated = line;
        while (ctx.measureText(`${truncated}…`).width > maxWidth && truncated.length > 1) {
          truncated = truncated.slice(0, -1);
        }
        ctx.fillText(`${truncated}…`, x, currentY);
        return currentY + lineHeight;
      }
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

async function renderFrontCanvas({
  fullName,
  roleLabel,
  division,
  title,
  employeeCode,
  phone,
  avatarSrc,
  skpNumber
}) {
  // CR80 Portrait @ 300 DPI: 638 x 1012 px
  const W = 638;
  const H = 1012;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Card clip
  drawRoundedRect(ctx, 0, 0, W, H, 36);
  ctx.clip();

  // Clean off-white corporate canvas
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Subtle geometric watermark corner (bottom-right)
  ctx.fillStyle = 'rgba(200, 30, 30, 0.035)';
  ctx.beginPath();
  ctx.moveTo(W, H - 300);
  ctx.lineTo(W, H);
  ctx.lineTo(W - 260, H);
  ctx.closePath();
  ctx.fill();

  // Top Executive Charcoal Band with diagonal crimson slash
  ctx.fillStyle = '#14171F';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, 240);
  ctx.lineTo(0, 295);
  ctx.closePath();
  ctx.fill();

  // Crimson geometric accent ribbon along diagonal
  ctx.fillStyle = '#C81E1E';
  ctx.beginPath();
  ctx.moveTo(0, 295);
  ctx.lineTo(W, 240);
  ctx.lineTo(W, 258);
  ctx.lineTo(0, 313);
  ctx.closePath();
  ctx.fill();

  // Subtle top-right crimson highlight shape
  ctx.fillStyle = 'rgba(200, 30, 30, 0.22)';
  ctx.beginPath();
  ctx.moveTo(W - 180, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, 175);
  ctx.closePath();
  ctx.fill();

  // Company Logo + Name in Header
  const logoImg = await loadImage(urdLogo);
  if (logoImg) {
    drawRoundedRect(ctx, 44, 46, 76, 76, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.drawImage(logoImg, 52, 54, 60, 60);
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 25px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('PT UPAYA RIKSA DAYA', 138, 80);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = '500 16px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('PJK3 PEMERIKSAAN & PENGUJIAN K3', 138, 108);

  // Portrait Photo Frame (squircle 232 x 264) centered overlapping diagonal
  const photoW = 224;
  const photoH = 252;
  const photoX = (W - photoW) / 2;
  const photoY = 166;

  // Outer white card frame shadow
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.18)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  drawRoundedRect(ctx, photoX - 10, photoY - 10, photoW + 20, photoH + 20, 30);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  // Crimson thin inner frame
  drawRoundedRect(ctx, photoX - 3, photoY - 3, photoW + 6, photoH + 6, 24);
  ctx.strokeStyle = 'rgba(200, 30, 30, 0.25)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const avatarImg = await loadImage(avatarSrc);
  ctx.save();
  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 22);
  ctx.clip();
  if (avatarImg) {
    const scale = Math.max(photoW / avatarImg.width, photoH / avatarImg.height);
    const dw = avatarImg.width * scale;
    const dh = avatarImg.height * scale;
    ctx.drawImage(avatarImg, photoX + (photoW - dw) / 2, photoY + (photoH - dh) / 2, dw, dh);
  } else {
    const bgGrad = ctx.createLinearGradient(photoX, photoY, photoX + photoW, photoY + photoH);
    bgGrad.addColorStop(0, '#1E293B');
    bgGrad.addColorStop(1, '#0F172A');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(photoX, photoY, photoW, photoH);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 76px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getInitials(fullName), W / 2, photoY + photoH / 2 + 4);
  }
  ctx.restore();

  // Name & Title
  const cx = W / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#111827';
  ctx.font = '800 36px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  const afterNameY = drawWrappedText(ctx, fullName || 'Nama Karyawan', cx, 480, W - 80, 44, 2);

  // Crimson accent rule under name
  ctx.fillStyle = '#C81E1E';
  drawRoundedRect(ctx, cx - 28, afterNameY - 4, 56, 5, 3);
  ctx.fill();

  // Primary Title (no duplicate!)
  const primaryTitle = (title || roleLabel || 'Karyawan').toUpperCase();
  ctx.fillStyle = '#C81E1E';
  ctx.font = '700 19px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(primaryTitle, cx, afterNameY + 32);

  // Metadata Box
  const boxY = afterNameY + 60;
  const rows = [
    { label: 'ID KARYAWAN', value: employeeCode, mono: true },
    { label: 'DIVISI', value: division || roleLabel },
    { label: 'TELEPON', value: phone || '-' }
  ];
  if (skpNumber) {
    rows.push({ label: 'NO. SKP K3', value: skpNumber, mono: true });
  }

  const boxH = rows.length * 46 + 26;
  drawRoundedRect(ctx, 48, boxY, W - 96, boxH, 20);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  let rowY = boxY + 42;
  rows.forEach((row, idx) => {
    if (idx > 0) {
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(72, rowY - 28);
      ctx.lineTo(W - 72, rowY - 28);
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748B';
    ctx.font = '700 14px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(row.label, 72, rowY);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#0F172A';
    ctx.font = row.mono
      ? '700 18px ui-monospace, SFMono-Regular, Menlo, monospace'
      : '600 18px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
    const val = String(row.value);
    ctx.fillText(val.length > 26 ? `${val.slice(0, 25)}…` : val, W - 72, rowY);
    rowY += 46;
  });

  // Clean decorative verification barcode above footer
  const bars = getBarcodeBars(employeeCode);
  const totalUnits = bars.reduce((a, b) => a + b + 1, 0);
  const barcodeW = 300;
  const unitW = barcodeW / totalUnits;
  let bx = (W - barcodeW) / 2;
  const by = H - 142;
  ctx.fillStyle = '#1E293B';
  bars.forEach((w, i) => {
    if (i % 2 === 0) {
      ctx.fillRect(bx, by, Math.max(1.5, w * unitW), 34);
    }
    bx += (w + 1) * unitW;
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748B';
  ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(employeeCode, cx, H - 90);

  // Footer band
  ctx.fillStyle = '#14171F';
  ctx.fillRect(0, H - 64, W, 64);
  ctx.fillStyle = '#C81E1E';
  ctx.fillRect(0, H - 70, W, 6);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 15px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('BETTER SAFETY PARTNER  •  RIKSA UJI, URD PASTI!', cx, H - 27);

  return canvas;
}

async function renderBackCanvas() {
  const W = 638;
  const H = 1012;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  drawRoundedRect(ctx, 0, 0, W, H, 36);
  ctx.clip();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Top matching dark executive bar + crimson accent
  ctx.fillStyle = '#14171F';
  ctx.fillRect(0, 0, W, 176);
  ctx.fillStyle = '#C81E1E';
  ctx.fillRect(0, 176, W, 8);

  const logoImg = await loadImage(urdLogo);
  if (logoImg) {
    drawRoundedRect(ctx, W / 2 - 36, 28, 72, 72, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.drawImage(logoImg, W / 2 - 28, 36, 56, 56);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 23px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('PT UPAYA RIKSA DAYA', W / 2, 134);

  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = '500 15px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Perusahaan Jasa Keselamatan & Kesehatan Kerja', W / 2, 158);

  // Terms section (clean typographic list, no heavy grey box)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#C81E1E';
  ctx.font = '800 15px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('KETENTUAN PENGGUNAAN KARTU', 56, 246);

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(56, 262);
  ctx.lineTo(W - 56, 262);
  ctx.stroke();

  const rules = [
    'Kartu ini merupakan tanda pengenal resmi karyawan/petugas PT Upaya Riksa Daya.',
    'Wajib dikenakan selama menjalankan tugas operasional dan riksa uji di lapangan.',
    'Kartu ini tidak dapat dipindahtangankan kepada pihak lain dengan alasan apa pun.',
    'Apabila menemukan kartu ini, mohon mengembalikannya ke kantor PT Upaya Riksa Daya.'
  ];

  let ry = 306;
  rules.forEach((rule, idx) => {
    // Number badge
    drawRoundedRect(ctx, 56, ry - 20, 28, 28, 8);
    ctx.fillStyle = '#FEF2F2';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#C81E1E';
    ctx.font = '700 15px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(String(idx + 1), 70, ry);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#334155';
    ctx.font = '500 18px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
    ry = drawWrappedText(ctx, rule, 100, ry, W - 156, 28, 3) + 18;
  });

  // Official URD Office Address & Contact block at bottom of back card
  drawRoundedRect(ctx, 56, 650, W - 112, 232, 20);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#C81E1E';
  ctx.font = '800 14px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('KANTOR PUSAT & KONTAK RESMI', 80, 690);

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(80, 704);
  ctx.lineTo(W - 80, 704);
  ctx.stroke();

  ctx.fillStyle = '#334155';
  ctx.font = '500 16px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  const afterAddrY = drawWrappedText(ctx, URD_OFFICE.address, 80, 734, W - 160, 24, 3);

  ctx.fillStyle = '#0F172A';
  ctx.font = '600 16px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`Telp: ${URD_OFFICE.phone}`, 80, Math.max(afterAddrY + 14, 816));

  ctx.fillStyle = '#475569';
  ctx.font = '500 15px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`Email: ${URD_OFFICE.email}`, 80, Math.max(afterAddrY + 40, 844));

  // Footer
  ctx.fillStyle = '#14171F';
  ctx.fillRect(0, H - 64, W, 64);
  ctx.fillStyle = '#C81E1E';
  ctx.fillRect(0, H - 70, W, 6);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 15px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(URD_OFFICE.website, W / 2, H - 27);

  return canvas;
}

function downloadCanvasPng(canvas, filename) {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function IdCardVisual({ user, meData, profileForm, side = 'front', compact = false }) {
  const fullName = profileForm?.fullName || user?.fullName || 'Nama Karyawan';
  const roleLabel = ROLE_LABELS[user?.role] || user?.role || 'Karyawan';
  const division = ROLE_DIVISIONS[user?.role] || roleLabel;
  const title = (profileForm?.signerTitle || user?.signerTitle || roleLabel).trim();
  const phone = profileForm?.phone || user?.phone || '-';
  const avatarSrc = profileForm?.avatarUrl || user?.avatarUrl;
  const employeeCode = getEmployeeCode(user, meData);
  const skpNumber = meData?.skpNumber || user?.skpNumber || null;
  const bars = getBarcodeBars(employeeCode);

  const widthClass = compact ? 'w-[254px]' : 'w-[288px] sm:w-[304px]';

  if (side === 'back') {
    return (
      <div
        className={`${widthClass} aspect-[54/85.6] rounded-[18px] bg-white text-[#111827] border border-black/10 shadow-[0_16px_36px_-10px_rgba(15,23,42,0.18)] overflow-hidden flex flex-col justify-between select-none shrink-0`}
      >
        <div>
          {/* Matching Executive Header */}
          <div className="bg-[#14171F] px-5 pt-4 pb-3.5 text-center text-white border-b-[3px] border-[#C81E1E]">
            <div className="h-9 w-9 rounded-lg bg-white p-1 mx-auto flex items-center justify-center shadow-xs">
              <img src={urdLogo} alt="URD" className="h-full w-full object-contain" />
            </div>
            <p className="text-[11px] font-extrabold tracking-wide mt-2 leading-tight">
              PT UPAYA RIKSA DAYA
            </p>
            <p className="text-[8.5px] text-white/70 mt-0.5">
              Perusahaan Jasa Keselamatan &amp; Kesehatan Kerja
            </p>
          </div>

          {/* Clean Typographic Terms */}
          <div className="px-5 pt-4 text-left">
            <p className="text-[8.5px] font-extrabold tracking-wider text-[#C81E1E] uppercase pb-1.5 border-b border-slate-200">
              Ketentuan Penggunaan Kartu
            </p>
            <ol className="mt-2.5 space-y-2 text-[9.5px] leading-snug text-slate-600">
              {[
                'Tanda pengenal resmi karyawan/petugas PT Upaya Riksa Daya.',
                'Wajib dikenakan selama menjalankan tugas operasional & riksa uji.',
                'Tidak dapat dipindahtangankan kepada pihak lain.',
                'Jika ditemukan, mohon dikembalikan ke kantor PT Upaya Riksa Daya.'
              ].map((rule, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="h-4 w-4 rounded bg-rose-50 text-[#C81E1E] font-bold text-[8.5px] flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span>{rule}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div>
          <div className="mx-5 mb-3.5 p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-left space-y-1.5">
            <p className="text-[8px] font-extrabold tracking-wider text-[#C81E1E] uppercase pb-1 border-b border-slate-200/80">
              Kantor Pusat &amp; Kontak Resmi
            </p>
            <p className="text-[8.5px] leading-snug text-slate-600">
              {URD_OFFICE.address}
            </p>
            <div className="pt-0.5 space-y-0.5 text-[8.5px]">
              <p className="font-semibold text-[#0F172A]">Telp: {URD_OFFICE.phone}</p>
              <p className="text-slate-600 truncate">Email: {URD_OFFICE.email}</p>
            </div>
          </div>

          <div className="h-[3px] bg-[#C81E1E]" />
          <div className="bg-[#14171F] text-white text-center py-2 text-[9px] font-semibold tracking-wide">
            {URD_OFFICE.website}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${widthClass} aspect-[54/85.6] rounded-[18px] bg-white text-[#111827] border border-black/10 shadow-[0_16px_36px_-10px_rgba(15,23,42,0.18)] overflow-hidden flex flex-col justify-between select-none shrink-0 relative`}
    >
      <div>
        {/* Executive Charcoal Diagonal Header + Crimson Ribbon */}
        <div className="relative h-[118px] bg-[#14171F] overflow-hidden">
          {/* Subtle top-right crimson geometric accent */}
          <div
            className="absolute top-0 right-0 w-24 h-24 bg-[#C81E1E]/25"
            style={{ clipPath: 'polygon(100% 0, 0 0, 100% 100%)' }}
          />
          <div className="relative z-10 px-4 pt-3.5 flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-white p-1 flex items-center justify-center shrink-0 shadow-xs">
              <img src={urdLogo} alt="URD" className="h-full w-full object-contain" />
            </div>
            <div className="min-w-0 text-left">
              <p className="text-[11px] font-extrabold text-white tracking-wide leading-tight truncate">
                PT UPAYA RIKSA DAYA
              </p>
              <p className="text-[8px] font-medium text-white/70 tracking-wider uppercase mt-0.5 truncate">
                PJK3 Pemeriksaan &amp; Pengujian K3
              </p>
            </div>
          </div>

          {/* Diagonal crimson slash + white cut */}
          <svg
            viewBox="0 0 300 42"
            preserveAspectRatio="none"
            className="absolute bottom-0 left-0 w-full h-7 pointer-events-none"
          >
            <polygon points="0,34 300,8 300,42 0,42" fill="#FFFFFF" />
            <polygon points="0,27 300,1 300,9 0,35" fill="#C81E1E" />
          </svg>
        </div>

        {/* Framed Portrait Squircle Photo */}
        <div className="-mt-[54px] flex justify-center relative z-10">
          <div className="p-1.5 rounded-[18px] bg-white shadow-[0_8px_20px_-4px_rgba(15,23,42,0.18)]">
            <div className="w-[92px] h-[104px] rounded-[13px] overflow-hidden bg-gradient-to-br from-slate-800 to-slate-950 text-white font-bold text-2xl flex items-center justify-center ring-1 ring-[#C81E1E]/25">
              {avatarSrc ? (
                <img src={avatarSrc} alt={fullName} className="h-full w-full object-cover" />
              ) : (
                getInitials(fullName)
              )}
            </div>
          </div>
        </div>

        {/* Name & Single Clean Title */}
        <div className="px-4 pt-2.5 text-center">
          <p className="text-[15px] font-extrabold text-[#111827] leading-snug line-clamp-2">
            {fullName}
          </p>
          <div className="w-7 h-[2.5px] rounded-full bg-[#C81E1E] mx-auto my-1.5" />
          <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#C81E1E] truncate">
            {title}
          </p>
        </div>

        {/* Crisp Info Panel (No truncated username) */}
        <div className="mx-4 mt-3 rounded-xl bg-slate-50 border border-slate-200/80 divide-y divide-slate-200/70 px-3 text-[9.5px]">
          <div className="py-1.5 flex items-center justify-between gap-2">
            <span className="font-bold text-slate-400 uppercase text-[8px] tracking-wider">
              ID Karyawan
            </span>
            <span className="font-bold text-[#0F172A] font-mono">{employeeCode}</span>
          </div>
          <div className="py-1.5 flex items-center justify-between gap-2">
            <span className="font-bold text-slate-400 uppercase text-[8px] tracking-wider">
              Divisi
            </span>
            <span className="font-semibold text-[#0F172A] truncate text-right">{division}</span>
          </div>
          <div className="py-1.5 flex items-center justify-between gap-2">
            <span className="font-bold text-slate-400 uppercase text-[8px] tracking-wider">
              Telepon
            </span>
            <span className="font-semibold text-[#0F172A] truncate">{phone}</span>
          </div>
          {skpNumber && (
            <div className="py-1.5 flex items-center justify-between gap-2">
              <span className="font-bold text-slate-400 uppercase text-[8px] tracking-wider">
                No. SKP K3
              </span>
              <span className="font-bold text-[#0F172A] font-mono truncate">{skpNumber}</span>
            </div>
          )}
        </div>
      </div>

      {/* Barcode + Executive Footer */}
      <div>
        <div className="px-6 pb-2 flex flex-col items-center">
          <div className="flex items-stretch justify-center gap-[1.5px] h-5 w-[132px] overflow-hidden opacity-85">
            {bars.map((w, idx) => (
              <span
                key={idx}
                style={{ flexGrow: w }}
                className={idx % 2 === 0 ? 'bg-slate-800 h-full' : 'bg-transparent h-full'}
              />
            ))}
          </div>
          <span className="text-[7.5px] font-mono font-semibold text-slate-400 tracking-widest mt-0.5">
            {employeeCode}
          </span>
        </div>

        <div className="h-[3px] bg-[#C81E1E]" />
        <div className="bg-[#14171F] text-white text-center py-2 text-[7.5px] font-bold tracking-wider uppercase">
          Better Safety Partner • Riksa Uji, URD Pasti!
        </div>
      </div>
    </div>
  );
}

export function useIdCardActions({ user, meData, profileForm }) {
  const [exporting, setExporting] = useState(false);
  const toast = useToast();

  const buildPayload = () => {
    const roleLabel = ROLE_LABELS[user?.role] || user?.role || 'Karyawan';
    return {
      fullName: profileForm?.fullName || user?.fullName || 'Nama Karyawan',
      roleLabel,
      division: ROLE_DIVISIONS[user?.role] || roleLabel,
      title: (profileForm?.signerTitle || user?.signerTitle || roleLabel).trim(),
      employeeCode: getEmployeeCode(user, meData),
      phone: profileForm?.phone || user?.phone || '-',
      avatarSrc: profileForm?.avatarUrl || user?.avatarUrl,
      signatureUrl: user?.signatureUrl || null,
      skpNumber: meData?.skpNumber || user?.skpNumber || null,
      createdAt: meData?.createdAt || user?.createdAt || null
    };
  };

  const handleDownloadPng = async (side = 'front') => {
    setExporting(true);
    try {
      const payload = buildPayload();
      const canvas =
        side === 'back' ? await renderBackCanvas(payload) : await renderFrontCanvas(payload);
      const safeName = (payload.fullName || 'karyawan')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      downloadCanvasPng(canvas, `id-card-urd-${safeName}-${side}.png`);
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = async () => {
    const win = window.open('', '_blank', 'width=820,height=640');
    if (!win) {
      toast('Pop-up diblokir browser. Izinkan pop-up untuk mencetak ID Card.', 'error');
      return;
    }
    setExporting(true);
    try {
      const payload = buildPayload();
      const [frontCanvas, backCanvas] = await Promise.all([
        renderFrontCanvas(payload),
        renderBackCanvas(payload)
      ]);
      const frontUrl = frontCanvas.toDataURL('image/png');
      const backUrl = backCanvas.toDataURL('image/png');

      const safeTitleName = String(payload.fullName || 'Pengguna')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
      try { win.opener = null; } catch { /* ignore */ }
      win.document.write(`<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>ID Card - ${safeTitleName}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, sans-serif; background: #f8fafc; display: flex; flex-direction: column; align-items: center; padding: 24px; }
    h1 { font-size: 14px; color: #334155; margin: 0 0 16px; font-weight: 600; }
    .sheet { display: flex; gap: 16mm; flex-wrap: wrap; justify-content: center; }
    .card-wrap { text-align: center; }
    .card-wrap img { width: 54mm; height: 85.6mm; border-radius: 3mm; box-shadow: 0 4px 16px rgba(0,0,0,0.12); border: 0.3mm solid #e2e8f0; display: block; }
    .card-wrap span { display: block; margin-top: 6px; font-size: 11px; color: #64748b; }
    @media print {
      body { background: #fff; padding: 0; }
      h1, .card-wrap span { display: none; }
      .card-wrap img { box-shadow: none; }
    }
  </style>
</head>
<body>
  <h1>Pratinjau Cetak ID Card (Ukuran Standar CR80: 54 × 85,6 mm)</h1>
  <div class="sheet">
    <div class="card-wrap"><img src="${frontUrl}" alt="Sisi Depan" /><span>Sisi Depan</span></div>
    <div class="card-wrap"><img src="${backUrl}" alt="Sisi Belakang" /><span>Sisi Belakang</span></div>
  </div>
  <script>window.onload = function () { setTimeout(function () { window.print(); }, 250); };</script>
</body>
</html>`);
      win.document.close();
    } catch {
      try { win.close(); } catch { /* ignore */ }
      toast('Gagal menyiapkan pratinjau cetak ID Card.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return { exporting, handleDownloadPng, handlePrint };
}

export function IdCardTab({ user, meData, profileForm }) {
  const [mobileSide, setMobileSide] = useState('front');
  const { exporting, handleDownloadPng, handlePrint } = useIdCardActions({
    user,
    meData,
    profileForm
  });

  return (
    <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] overflow-hidden">
      <div className="px-6 py-4 border-b border-black/[0.06] dark:border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-[#C81E1E] dark:text-rose-400 flex items-center justify-center shrink-0">
            <IdentificationCard size={18} weight="duotone" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              ID Card Karyawan
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={DownloadSimple}
            loading={exporting}
            onClick={() => handleDownloadPng('front')}
          >
            Unduh Depan
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={DownloadSimple}
            loading={exporting}
            onClick={() => handleDownloadPng('back')}
          >
            Unduh Belakang
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            icon={Printer}
            loading={exporting}
            onClick={handlePrint}
          >
            Cetak / PDF
          </Button>
        </div>
      </div>

      {/* Preview Area */}
      <div className="p-6 sm:p-8 bg-[#F5F5F7]/70 dark:bg-white/[0.02]">
        {/* Mobile toggle */}
        <div className="flex sm:hidden justify-center mb-5">
          <button
            type="button"
            onClick={() => setMobileSide((prev) => (prev === 'front' ? 'back' : 'front'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white dark:bg-[#1C1F2B] border border-black/10 dark:border-white/10 text-[#1D1D1F] dark:text-[#F5F5F7]"
          >
            <ArrowsLeftRight size={14} />
            Lihat Sisi {mobileSide === 'front' ? 'Belakang' : 'Depan'}
          </button>
        </div>

        {/* Mobile single card */}
        <div className="flex sm:hidden justify-center">
          <IdCardVisual user={user} meData={meData} profileForm={profileForm} side={mobileSide} />
        </div>

        {/* Desktop side-by-side Front & Back */}
        <div className="hidden sm:flex items-start justify-center gap-8 lg:gap-12 flex-wrap">
          <div className="flex flex-col items-center gap-2.5">
            <IdCardVisual user={user} meData={meData} profileForm={profileForm} side="front" />
            <span className="text-[11px] font-semibold text-[#6E6E73] dark:text-[#98989D]">
              Sisi Depan
            </span>
          </div>
          <div className="flex flex-col items-center gap-2.5">
            <IdCardVisual user={user} meData={meData} profileForm={profileForm} side="back" />
            <span className="text-[11px] font-semibold text-[#6E6E73] dark:text-[#98989D]">
              Sisi Belakang
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

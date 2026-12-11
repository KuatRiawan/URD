import { CheckCircle, Circle } from '@phosphor-icons/react';

export function evaluatePasswordStrength(password = '') {
  const pw = String(password || '');
  const checks = [
    { key: 'length', label: 'Min. 8 karakter', passed: pw.length >= 8 },
    { key: 'letter', label: 'Huruf (A–Z)', passed: /[A-Za-z]/.test(pw) },
    { key: 'number', label: 'Angka (0–9)', passed: /\d/.test(pw) },
    { key: 'symbol', label: 'Simbol (!@#...)', passed: /[^A-Za-z0-9\s]/.test(pw) }
  ];
  const score = checks.filter((c) => c.passed).length;
  const isStrong = score === checks.length;
  const label =
    pw.length === 0
      ? ''
      : score <= 1
        ? 'Sangat Lemah'
        : score === 2
          ? 'Lemah'
          : score === 3
            ? 'Cukup (belum lengkap)'
            : 'Kuat';
  const color =
    score <= 1
      ? 'bg-rose-500 text-rose-700 dark:text-rose-400'
      : score === 2
        ? 'bg-orange-500 text-orange-700 dark:text-orange-400'
        : score === 3
          ? 'bg-amber-500 text-amber-700 dark:text-amber-400'
          : 'bg-emerald-500 text-emerald-700 dark:text-emerald-400';

  return { checks, score, isStrong, label, color };
}

export function isStrongPassword(password = '') {
  return evaluatePasswordStrength(password).isStrong;
}

export function PasswordStrengthIndicator({ password = '', showWhenEmpty = false }) {
  if (!showWhenEmpty && !password) return null;
  const { checks, score, label, color } = evaluatePasswordStrength(password);
  const barColor = color.split(' ')[0];
  const textColor = color.split(' ').slice(1).join(' ');

  return (
    <div className="mt-2 space-y-2 rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#F5F5F7]/70 dark:bg-white/[0.03] px-3 py-2.5">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-[#6E6E73] dark:text-[#98989D]">Kekuatan Kata Sandi</span>
        {label && <span className={`font-bold ${textColor}`}>{label}</span>}
      </div>
      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((step) => (
          <div
            key={step}
            className={`h-1.5 rounded-full transition-colors ${
              score >= step ? barColor : 'bg-black/[0.08] dark:bg-white/[0.10]'
            }`}
          />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-0.5">
        {checks.map((item) => (
          <div
            key={item.key}
            className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
              item.passed
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-[#6E6E73] dark:text-[#98989D]'
            }`}
          >
            {item.passed ? (
              <CheckCircle size={13} weight="fill" className="shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Circle size={13} className="shrink-0 opacity-60" />
            )}
            <span>{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

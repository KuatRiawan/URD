import { useState } from 'react';
import { Eye, EyeSlash, WarningCircle } from '@phosphor-icons/react';
import { Button } from '../../../components/ui/Button.jsx';
import {
  isStrongPassword,
  PasswordStrengthIndicator
} from '../../../components/ui/PasswordStrengthIndicator.jsx';

export function SecurityTab({
  passwordForm,
  setPasswordForm,
  passwordLoading,
  passwordError,
  onChangePassword
}) {
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  return (
    <form
      onSubmit={onChangePassword}
      className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] p-6 space-y-4"
    >
      <div>
        <h2 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">Ganti Kata Sandi</h2>
        <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-0.5">
          Minimal 8 karakter dengan kombinasi huruf, angka, dan simbol.
        </p>
      </div>

      {passwordError && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-400 font-medium">
          <WarningCircle size={15} className="shrink-0 text-[#C81E1E]" weight="bold" />
          <span>{passwordError}</span>
        </div>
      )}

      <div>
        <label
          htmlFor="currentPassword"
          className="block text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5"
        >
          Kata Sandi Saat Ini
        </label>
        <div className="relative">
          <input
            id="currentPassword"
            type={showCurrentPassword ? 'text' : 'password'}
            required
            value={passwordForm.currentPassword}
            onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
            className="w-full h-10 px-3.5 pr-10 text-sm rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none focus:ring-2 focus:ring-[#C81E1E]/25 focus:border-[#C81E1E]"
            placeholder="Masukkan kata sandi saat ini"
          />
          <button
            type="button"
            aria-label={showCurrentPassword ? 'Sembunyikan kata sandi saat ini' : 'Tampilkan kata sandi saat ini'}
            onClick={() => setShowCurrentPassword(!showCurrentPassword)}
            className="absolute right-0 top-1/2 -translate-y-1/2 grid size-11 sm:size-9 place-items-center text-slate-500 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            {showCurrentPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="newPassword"
            className="block text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5"
          >
            Kata Sandi Baru
          </label>
          <div className="relative">
            <input
              id="newPassword"
              type={showNewPassword ? 'text' : 'password'}
              required
              minLength={8}
              value={passwordForm.newPassword}
              onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
              className="w-full h-10 px-3.5 pr-10 text-sm rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none focus:ring-2 focus:ring-[#C81E1E]/25 focus:border-[#C81E1E]"
              placeholder="Minimal 8 karakter"
            />
            <button
              type="button"
              aria-label={showNewPassword ? 'Sembunyikan kata sandi baru' : 'Tampilkan kata sandi baru'}
              onClick={() => setShowNewPassword(!showNewPassword)}
              className="absolute right-0 top-1/2 -translate-y-1/2 grid size-11 sm:size-9 place-items-center text-slate-500 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              {showNewPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="confirmPassword"
            className="block text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5"
          >
            Ulangi Kata Sandi Baru
          </label>
          <div className="relative">
            <input
              id="confirmPassword"
              type={showConfirmPassword ? 'text' : 'password'}
              required
              value={passwordForm.confirmPassword}
              onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
              className="w-full h-10 px-3.5 pr-10 text-sm rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none focus:ring-2 focus:ring-[#C81E1E]/25 focus:border-[#C81E1E]"
              placeholder="Ulangi kata sandi baru"
            />
            <button
              type="button"
              aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi kata sandi' : 'Tampilkan konfirmasi kata sandi'}
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              className="absolute right-0 top-1/2 -translate-y-1/2 grid size-11 sm:size-9 place-items-center text-slate-500 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              {showConfirmPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>
      </div>

      <PasswordStrengthIndicator password={passwordForm.newPassword} showWhenEmpty />

      <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.07] flex items-center gap-2.5">
        <Button
          type="submit"
          variant="primary"
          size="sm"
          loading={passwordLoading}
          disabled={passwordLoading || !isStrongPassword(passwordForm.newPassword)}
        >
          Perbarui Kata Sandi
        </Button>
      </div>
    </form>
  );
}

import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useI18n } from '../i18n/i18nContext';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmLabel,
  destructive = true,
  loading = false,
  onConfirm,
  onCancel,
}) => {
  const { t } = useI18n();
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-xl bg-[#FFFFFF] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A] p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          {destructive && (
            <div className="p-2 rounded-lg bg-red-500/15 text-red-500 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
          )}
          <div>
            <h3 className="font-display text-lg font-bold text-[#081F16] dark:text-white">{title}</h3>
            <p className="mt-1.5 text-sm text-[#3A5448] dark:text-[#B3B3B3] leading-relaxed">{message}</p>
          </div>
        </div>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="px-4 py-2 rounded-lg text-sm font-medium border border-[#DDE4E0] dark:border-[#2A2A2A] text-[#081F16] dark:text-white hover:bg-[#F4F6F5] dark:hover:bg-[#202020] transition-colors"
          >
            {t('action.cancel')}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors disabled:opacity-60 ${
              destructive ? 'bg-red-600 hover:bg-red-700' : 'bg-[#FF7A00] hover:bg-[#E56D00]'
            }`}
          >
            {loading ? t('action.saving') : confirmLabel || t('action.confirm')}
          </button>
        </div>
      </div>
    </div>
  );
};

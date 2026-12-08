import React from 'react';
import {AlertTriangle, CloudUpload, X} from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  details?: string[];
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  details = [],
  confirmLabel,
  cancelLabel = 'Cancelar',
  variant = 'primary',
  loading = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-4 backdrop-blur-xs sm:items-center"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E2E6DF] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                variant === 'danger'
                  ? 'bg-red-50 text-red-700'
                  : 'bg-[#E9F2EC] text-[#1B4332]'
              }`}
            >
              {variant === 'danger' ? (
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              ) : (
                <CloudUpload className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <h3
                id="confirm-dialog-title"
                className="text-lg font-bold text-[#18221B]"
              >
                {title}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-[#526056]">
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            aria-label="Cerrar diálogo"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#526056] hover:bg-[#F1F4EE] disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {details.length > 0 && (
          <ul className="mt-4 space-y-1.5 rounded-xl border border-[#E2E6DF] bg-[#F7F8F5] p-3.5 text-sm text-[#2A362D]">
            {details.map((line, index) => (
              <li key={index} className="leading-snug">
                {line}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="h-12 min-w-[110px] rounded-xl border border-[#D4DBD0] bg-white px-5 text-sm font-semibold text-[#18221B] transition-colors hover:bg-[#F1F4EE] disabled:opacity-50 whitespace-nowrap"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`h-12 min-w-[140px] rounded-xl px-5 text-sm font-semibold text-white transition-colors disabled:opacity-60 whitespace-nowrap ${
              variant === 'danger'
                ? 'bg-red-700 hover:bg-red-800'
                : 'bg-[#1B4332] hover:bg-[#143325]'
            }`}
          >
            {loading ? 'Procesando...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

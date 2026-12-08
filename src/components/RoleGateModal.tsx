import React, {useEffect, useState} from 'react';
import {KeyRound, ShieldCheck, UserCheck, X} from 'lucide-react';
import type {UserRole} from '../types';

interface RoleGateModalProps {
  open: boolean;
  canDismiss: boolean;
  currentRole: UserRole | null;
  onSelectWorker: () => void;
  onUnlockOwnerWithPassword: (password: string) => boolean;
  onClose: () => void;
}

export const RoleGateModal: React.FC<RoleGateModalProps> = ({
  open,
  canDismiss,
  currentRole,
  onSelectWorker,
  onUnlockOwnerWithPassword,
  onClose,
}) => {
  const [ownerStep, setOwnerStep] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setOwnerStep(false);
      setPasswordInput('');
      setErrorMsg(null);
    }
  }, [open]);

  if (!open) return null;

  const handleClose = () => {
    setOwnerStep(false);
    setPasswordInput('');
    setErrorMsg(null);
    onClose();
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = passwordInput.trim();
    if (!cleaned) {
      setErrorMsg('Ingresa la contraseña de propietario.');
      return;
    }

    const ok = onUnlockOwnerWithPassword(cleaned);
    if (!ok) {
      setErrorMsg(
        'Contraseña incorrecta. Acceso denegado al perfil de propietario.'
      );
      return;
    }

    setErrorMsg(null);
    setOwnerStep(false);
    setPasswordInput('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-gate-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-4 backdrop-blur-xs sm:items-center"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E2E6DF] bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <h2
            id="role-gate-title"
            className="text-xl font-bold tracking-tight text-[#18221B]"
          >
            {ownerStep ? 'Contraseña de Propietario' : 'Selecciona tu perfil'}
          </h2>
          {canDismiss && (
            <button
              type="button"
              onClick={handleClose}
              aria-label="Cerrar"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#526056] hover:bg-[#F1F4EE]"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {!ownerStep ? (
          <div className="mt-5 space-y-3">
            <button
              type="button"
              onClick={() => {
                setOwnerStep(false);
                setPasswordInput('');
                setErrorMsg(null);
                onSelectWorker();
              }}
              className={`flex w-full items-center gap-3.5 rounded-2xl border p-4 text-left transition-colors ${
                currentRole === 'worker'
                  ? 'border-[#1B4332] bg-[#E9F2EC]'
                  : 'border-[#DCE2D8] bg-[#F7F8F5] hover:bg-[#EEF2EB]'
              }`}
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#DCE2D8] bg-white text-[#1B4332]">
                <UserCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className="text-base font-bold text-[#18221B]">
                Trabajador
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setPasswordInput('');
                setOwnerStep(true);
              }}
              className={`flex w-full items-center gap-3.5 rounded-2xl border p-4 text-left transition-colors ${
                currentRole === 'owner'
                  ? 'border-[#1B4332] bg-[#E9F2EC]'
                  : 'border-[#DCE2D8] bg-white hover:bg-[#F7F8F5]'
              }`}
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1B4332] text-white">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className="text-base font-bold text-[#18221B]">
                Propietario
              </span>
            </button>
          </div>
        ) : (
          <form onSubmit={handlePasswordSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="owner-password-input"
                className="block text-sm font-semibold text-[#18221B]"
              >
                Ingresa la contraseña
              </label>
              <div className="relative mt-2">
                <KeyRound
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#69786D]"
                  aria-hidden="true"
                />
                <input
                  id="owner-password-input"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  autoFocus
                  placeholder="Contraseña de acceso"
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  className="font-mono-tabular h-12 w-full rounded-xl border border-[#CED6CA] bg-[#FBFDF9] pl-10 pr-4 text-base font-semibold text-[#18221B] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {errorMsg && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800"
              >
                {errorMsg}
              </p>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  setOwnerStep(false);
                  setPasswordInput('');
                  setErrorMsg(null);
                }}
                className="h-12 rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] px-4 text-sm font-semibold text-[#3A473D] hover:bg-[#EEF2EB]"
              >
                Volver
              </button>
              <button
                type="submit"
                className="h-12 flex-1 rounded-xl bg-[#1B4332] px-4 text-sm font-semibold text-white hover:bg-[#143325]"
              >
                Ingresar
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

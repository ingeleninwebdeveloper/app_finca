import React, {useState} from 'react';
import type {User} from 'firebase/auth';
import {
  CloudDownload,
  CloudUpload,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Globe,
  Link2,
  ListOrdered,
  LogOut,
  RefreshCw,
  Search,
  Trash2,
  Unlink,
  UserPlus,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  CalfRecord,
  CowRecord,
  DriveSyncState,
  LocalExpenseChange,
  LocalIncomeChange,
  LocalInvestmentChange,
  MilkRecord,
  SyncTarget,
} from '../types';
import {formatDateTimeSpanish} from '../lib/dates';
import {
  CALVES_EXCEL_FILENAME,
  COWS_EXCEL_FILENAME,
  type DrivePermission,
  EXPENSES_EXCEL_FILENAME,
  INCOMES_EXCEL_FILENAME,
  INVESTMENTS_EXCEL_FILENAME,
  MILK_EXCEL_FILENAME,
} from '../lib/googleDrive';
import {GoogleSignInButton} from './GoogleSignInButton';

interface DriveSyncSectionProps {
  user: User | null;
  hasAccessToken: boolean;
  isLoggingIn: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  isTestingBridge: boolean;
  isDiscovering: boolean;
  isManagingAccess: boolean;
  milkRecords: MilkRecord[];
  cows: CowRecord[];
  calves: CalfRecord[];
  expenses: LocalExpenseChange[];
  incomes: LocalIncomeChange[];
  investments: LocalInvestmentChange[];
  syncState: DriveSyncState;
  permissions: DrivePermission[];
  canManageSharing: boolean;
  onGoogleLogin: () => void;
  onGoogleLogout: () => void;
  onSaveBridgeUrl: (url: string) => void;
  onClearBridgeUrl: () => void;
  onCopyBridgeScript: () => void;
  onRequestSync: (target: SyncTarget) => void;
  onRequestImport: (target: SyncTarget) => void;
  onDiscoverSharedFiles: () => void;
  onLinkManualIds: (milkInput: string, cowsInput: string) => void;
  onRequestGrantEmail: (email: string) => void;
  onRequestEnableLinkAccess: () => void;
  onRequestRevokePermission: (permission: DrivePermission) => void;
  onRefreshPermissions: () => void;
  onCopyFarmInviteLink: () => void;
  onOpenCowsDirectory: () => void;
  onDownloadMilkExcel: () => void;
  onDownloadCowsExcel: () => void;
  onDownloadCalvesExcel: () => void;
  onDownloadExpensesExcel: () => void;
  onDownloadIncomesExcel: () => void;
  onDownloadInvestmentsExcel: () => void;
}

export const DriveSyncSection: React.FC<DriveSyncSectionProps> = ({
  user,
  hasAccessToken,
  isLoggingIn,
  isOnline,
  isSyncing,
  isTestingBridge,
  isDiscovering,
  isManagingAccess,
  milkRecords,
  cows,
  calves,
  expenses,
  incomes,
  investments,
  syncState,
  permissions,
  canManageSharing,
  onGoogleLogin,
  onGoogleLogout,
  onSaveBridgeUrl,
  onClearBridgeUrl,
  onCopyBridgeScript,
  onRequestSync,
  onRequestImport,
  onDiscoverSharedFiles,
  onLinkManualIds,
  onRequestGrantEmail,
  onRequestEnableLinkAccess,
  onRequestRevokePermission,
  onRefreshPermissions,
  onCopyFarmInviteLink,
  onOpenCowsDirectory,
  onDownloadMilkExcel,
  onDownloadCowsExcel,
  onDownloadCalvesExcel,
  onDownloadExpensesExcel,
  onDownloadIncomesExcel,
  onDownloadInvestmentsExcel,
}) => {
  const [workerEmail, setWorkerEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [manualMilkInput, setManualMilkInput] = useState('');
  const [manualCowsInput, setManualCowsInput] = useState('');
  const [showManualLink, setShowManualLink] = useState(false);
  const [bridgeInput, setBridgeInput] = useState(syncState.bridgeUrl || '');
  const [showBridgeGuide, setShowBridgeGuide] = useState(
    !syncState.bridgeUrl
  );

  const hasLinkedFiles = Boolean(syncState.milkFileId || syncState.cowsFileId);
  const hasBridge = Boolean(syncState.bridgeUrl);
  const anyoneCanWrite = permissions.some(
    (p) => p.type === 'anyone' && (p.role === 'writer' || p.role === 'owner')
  );
  const sharedUsers = permissions.filter((p) => p.type === 'user');

  const handleGrantSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = workerEmail.trim();
    if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setEmailError('Ingresa un correo de Google válido.');
      return;
    }
    setEmailError(null);
    onRequestGrantEmail(cleaned);
    setWorkerEmail('');
  };

  const handleManualLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onLinkManualIds(manualMilkInput, manualCowsInput);
    setManualMilkInput('');
    setManualCowsInput('');
    setShowManualLink(false);
  };

  const handleBridgeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveBridgeUrl(bridgeInput);
  };

  return (
    <div className="space-y-6">
      {/* Conexión directa sin pedir cuenta de Google al usuario o trabajador */}
      <section className="rounded-2xl border border-[#B7D7C2] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#1B4332]">
              {hasBridge
                ? 'Conexión directa activa · Sin pedir cuenta de Google'
                : 'Recomendado · Evita pedir autorización de Google'}
            </p>
            <h2 className="mt-1 text-xl font-bold text-[#18221B]">
              Subir a Drive sin iniciar sesión en cada celular
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-[#526056]">
              Conecta una sola vez un puente de Google Apps Script en tu propia
              cuenta. Así el trabajador (y tú) pueden guardar y actualizar los
              registros en tu Drive sin que Google pida autorización ni inicio de
              sesión.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowBridgeGuide((prev) => !prev)}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] px-3.5 py-2 text-xs font-semibold text-[#18221B] hover:bg-[#EEF2EB] whitespace-nowrap"
          >
            <Code2 className="h-4 w-4 text-[#1B4332]" aria-hidden="true" />
            <span>
              {showBridgeGuide ? 'Ocultar instrucciones' : 'Ver cómo activarlo'}
            </span>
          </button>
        </div>

        {showBridgeGuide && (
          <div className="mt-4 space-y-3 rounded-xl border border-[#E2E6DF] bg-[#F7F8F5] p-4 text-sm text-[#2A362D]">
            <ol className="list-decimal space-y-1.5 pl-5 text-xs sm:text-sm">
              <li>
                Abre{' '}
                <a
                  href="https://script.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#1B4332] underline"
                >
                  script.google.com
                </a>{' '}
                con tu cuenta de Google y haz clic en <strong>Nuevo proyecto</strong>.
              </li>
              <li>
                Borra todo el texto que aparece, copia el código con el botón de
                abajo y pégalo en el editor.
              </li>
              <li>
                Haz clic en <strong>Implementar → Nueva implementación</strong>,
                elige tipo <strong>Aplicación web</strong>, en{' '}
                <em>Ejecutar como</em> selecciona <strong>Yo</strong> y en{' '}
                <em>Quién tiene acceso</em> elige{' '}
                <strong>Cualquier persona</strong>.
              </li>
              <li>
                Autoriza esa única vez en tu cuenta, copia el enlace que termina
                en <code>/exec</code> y pégalo aquí abajo.
              </li>
            </ol>

            <button
              type="button"
              onClick={onCopyBridgeScript}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#1B4332] bg-white px-4 text-xs font-semibold text-[#1B4332] hover:bg-[#E9F2EC]"
            >
              <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Copiar código de Google Apps Script</span>
            </button>
          </div>
        )}

        <form onSubmit={handleBridgeSubmit} className="mt-4 space-y-2.5">
          <label
            htmlFor="apps-script-bridge-url"
            className="block text-sm font-semibold text-[#18221B]"
          >
            Enlace de la aplicación web de Google Apps Script
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="apps-script-bridge-url"
              type="url"
              placeholder="https://script.google.com/macros/s/.../exec"
              value={bridgeInput}
              onChange={(e) => setBridgeInput(e.target.value)}
              className="h-12 flex-1 rounded-xl border border-[#CED6CA] bg-[#FBFDF9] px-4 text-sm text-[#18221B] placeholder:text-[#849287] focus:border-[#1B4332] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={!isOnline || isTestingBridge}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-5 text-sm font-semibold text-white hover:bg-[#143325] disabled:opacity-50 whitespace-nowrap"
            >
              <CloudUpload className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {isTestingBridge
                  ? 'Verificando...'
                  : hasBridge
                    ? 'Actualizar enlace'
                    : 'Activar enlace directo'}
              </span>
            </button>
            {hasBridge && (
              <button
                type="button"
                onClick={() => {
                  setBridgeInput('');
                  onClearBridgeUrl();
                }}
                className="inline-flex h-12 items-center justify-center gap-1.5 rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] px-4 text-xs font-semibold text-[#3A473D] hover:bg-[#EEF2EB] whitespace-nowrap"
              >
                <Unlink className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Desconectar</span>
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Estado de conexión y cuenta de Google */}
      <section className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold">
              {isOnline ? (
                <>
                  <Wifi
                    className="h-4 w-4 text-[#2D6A4F]"
                    aria-hidden="true"
                  />
                  <span className="text-[#2D6A4F]">
                    Conectado a internet · Listo para actualizar Drive
                  </span>
                </>
              ) : (
                <>
                  <WifiOff
                    className="h-4 w-4 text-amber-700"
                    aria-hidden="true"
                  />
                  <span className="text-amber-800">
                    Sin conexión · Tus registros están seguros en el celular
                  </span>
                </>
              )}
            </div>
            <h2 className="mt-2 text-xl font-bold text-[#18221B]">
              Respaldo y acceso compartido en Google Drive
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-[#526056]">
              Conecta tu cuenta de Google para crear, compartir o actualizar los
              archivos Excel de la finca El Retiro, aunque el trabajador use una
              cuenta diferente a la del dueño.
            </p>
          </div>

          <div className="shrink-0">
            {hasAccessToken && user ? (
              <div className="flex flex-col items-start gap-2 sm:items-end">
                <div className="text-sm">
                  <p className="font-semibold text-[#18221B]">
                    {user.displayName || 'Cuenta conectada'}
                  </p>
                  <p className="text-xs text-[#526056]">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={onGoogleLogout}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] px-3.5 py-2 text-xs font-semibold text-[#3A473D] hover:bg-[#EEF2EB] whitespace-nowrap"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cerrar sesión</span>
                </button>
              </div>
            ) : (
              <GoogleSignInButton
                onClick={onGoogleLogin}
                disabled={!isOnline}
                loading={isLoggingIn}
              />
            )}
          </div>
        </div>

        {/* Ubicación en Google Drive / Crear o localizar carpeta */}
        <div className="mt-5 flex flex-col gap-3 border-t border-[#EEF2EB] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-sm text-[#3A473D]">
            <FolderOpen
              className="mt-0.5 h-4 w-4 shrink-0 text-[#1B4332]"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold text-[#18221B]">
                Carpeta en Google Drive: Finca El Retiro
              </p>
              <p className="text-xs text-[#526056]">
                {syncState.milkFileId &&
                syncState.cowsFileId &&
                syncState.calvesFileId &&
                syncState.expensesFileId &&
                syncState.incomesFileId &&
                syncState.investmentsFileId
                  ? 'Todos los archivos (leche, vacas, crías, gastos, ingresos e inversiones) están en tu carpeta "Finca El Retiro" en Google Drive.'
                  : 'Los archivos de leche, vacas, crías, gastos, ingresos e inversiones se crean dentro de la carpeta "Finca El Retiro" al sincronizar.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {syncState.folderWebViewLink && (
              <a
                href={syncState.folderWebViewLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] px-3.5 py-2 text-xs font-semibold text-[#1B4332] hover:bg-[#EEF2EB] whitespace-nowrap"
              >
                <span>Abrir carpeta en Drive</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
            {(!syncState.milkFileId ||
              !syncState.cowsFileId ||
              !syncState.calvesFileId ||
              !syncState.expensesFileId ||
              !syncState.incomesFileId ||
              !syncState.investmentsFileId) && (
              <button
                type="button"
                onClick={() => onRequestSync('all')}
                disabled={!isOnline || isSyncing}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1B4332] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#143325] disabled:opacity-50 whitespace-nowrap"
              >
                <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Crear archivos en Drive ahora</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Tarjetas de los archivos en Drive */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Archivo de Leche */}
        <article className="flex flex-col justify-between rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E9F2EC] text-[#1B4332]">
                <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
              </div>
              {syncState.milkWebViewLink && (
                <a
                  href={syncState.milkWebViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4DBD0] px-3 py-1.5 text-xs font-semibold text-[#1B4332] hover:bg-[#F7F8F5] whitespace-nowrap"
                >
                  <span>Abrir en Drive</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>

            <h3 className="mt-4 text-lg font-bold text-[#18221B]">
              {MILK_EXCEL_FILENAME}
            </h3>
            <p className="mt-1 text-sm text-[#526056]">
              Columnas: <strong>Fecha</strong> y{' '}
              <strong>Litros de Leche</strong>.
            </p>

            <div className="mt-4 space-y-1 border-t border-[#EEF2EB] pt-4 text-sm text-[#3A473D]">
              <p>
                Pendientes en el celular:{' '}
                <strong className="font-mono-tabular">
                  {milkRecords.length}
                </strong>
              </p>
              <p>
                Archivo en Drive:{' '}
                <span className="font-medium">
                  {syncState.milkFileId
                    ? syncState.milkOwnerEmail
                      ? `Vinculado (${syncState.milkOwnerEmail})`
                      : 'Vinculado'
                    : 'Se creará al actualizar'}
                </span>
              </p>
              <p>
                Última actualización en Drive:{' '}
                <span className="font-medium">
                  {formatDateTimeSpanish(syncState.lastMilkSyncAt)}
                </span>
              </p>
              <p
                className={
                  syncState.milkPendingSync || milkRecords.length > 0
                    ? 'font-semibold text-amber-800'
                    : 'text-[#2D6A4F]'
                }
              >
                {syncState.milkPendingSync || milkRecords.length > 0
                  ? 'Hay registros pendientes por subir y limpiar del celular'
                  : 'Memoria del celular limpia'}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => onRequestSync('milk')}
                disabled={!isOnline || isSyncing}
                className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#143325] disabled:opacity-50 whitespace-nowrap"
              >
                <CloudUpload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Actualizar leche</span>
              </button>
              <button
                type="button"
                onClick={onDownloadMilkExcel}
                disabled={milkRecords.length === 0}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[#D4DBD0] bg-white px-4 text-sm font-semibold text-[#18221B] transition-colors hover:bg-[#F7F8F5] disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Descargar</span>
              </button>
            </div>
            {(syncState.milkFileId || hasBridge) && (
              <button
                type="button"
                onClick={() => onRequestImport('milk')}
                disabled={!isOnline || isSyncing}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] px-4 text-xs font-semibold text-[#2A362D] transition-colors hover:bg-[#EEF2EB] disabled:opacity-50 whitespace-nowrap"
              >
                <CloudDownload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Traer datos actuales desde Drive</span>
              </button>
            )}
          </div>
        </article>

        {/* Archivo de Vacas */}
        <article className="flex flex-col justify-between rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E9F2EC] text-[#1B4332]">
                <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onOpenCowsDirectory}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#1B4332] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B4332] hover:bg-[#E9F2EC] whitespace-nowrap"
                >
                  <ListOrdered className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ver registro de animales</span>
                </button>
                {syncState.cowsWebViewLink && (
                  <a
                    href={syncState.cowsWebViewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4DBD0] px-3 py-1.5 text-xs font-semibold text-[#3A473D] hover:bg-[#F7F8F5] whitespace-nowrap"
                  >
                    <span>Abrir en Drive</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>

            <h3 className="mt-4 text-lg font-bold text-[#18221B]">
              {COWS_EXCEL_FILENAME}
            </h3>
            <p className="mt-1 text-sm text-[#526056]">
              Columnas: <strong>Nombre de la Vaca</strong> y{' '}
              <strong>Última Fecha de Parto</strong>.
            </p>

            <div className="mt-4 space-y-1 border-t border-[#EEF2EB] pt-4 text-sm text-[#3A473D]">
              <p>
                Pendientes en el celular:{' '}
                <strong className="font-mono-tabular">{cows.length}</strong>
              </p>
              <p>
                Archivo en Drive:{' '}
                <span className="font-medium">
                  {syncState.cowsFileId
                    ? syncState.cowsOwnerEmail
                      ? `Vinculado (${syncState.cowsOwnerEmail})`
                      : 'Vinculado'
                    : 'Se creará al actualizar'}
                </span>
              </p>
              <p>
                Última actualización en Drive:{' '}
                <span className="font-medium">
                  {formatDateTimeSpanish(syncState.lastCowsSyncAt)}
                </span>
              </p>
              <p
                className={
                  syncState.cowsPendingSync || cows.length > 0
                    ? 'font-semibold text-amber-800'
                    : 'text-[#2D6A4F]'
                }
              >
                {syncState.cowsPendingSync || cows.length > 0
                  ? 'Hay cambios pendientes por subir y limpiar del celular'
                  : 'Memoria del celular limpia'}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => onRequestSync('cows')}
                disabled={!isOnline || isSyncing}
                className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#143325] disabled:opacity-50 whitespace-nowrap"
              >
                <CloudUpload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Actualizar vacas</span>
              </button>
              <button
                type="button"
                onClick={onDownloadCowsExcel}
                disabled={cows.length === 0}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[#D4DBD0] bg-white px-4 text-sm font-semibold text-[#18221B] transition-colors hover:bg-[#F7F8F5] disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Descargar</span>
              </button>
            </div>
            {(syncState.cowsFileId || hasBridge) && (
              <button
                type="button"
                onClick={() => onRequestImport('cows')}
                disabled={!isOnline || isSyncing}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] px-4 text-xs font-semibold text-[#2A362D] transition-colors hover:bg-[#EEF2EB] disabled:opacity-50 whitespace-nowrap"
              >
                <CloudDownload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Traer datos actuales desde Drive</span>
              </button>
            )}
          </div>
        </article>

        {/* Archivo de Crías */}
        <article className="flex flex-col justify-between rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E9F2EC] text-[#1B4332]">
                <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
              </div>
              {syncState.calvesWebViewLink && (
                <a
                  href={syncState.calvesWebViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4DBD0] px-3 py-1.5 text-xs font-semibold text-[#1B4332] hover:bg-[#F7F8F5] whitespace-nowrap"
                >
                  <span>Abrir en Drive</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>

            <h3 className="mt-4 text-lg font-bold text-[#18221B]">
              {CALVES_EXCEL_FILENAME}
            </h3>
            <p className="mt-1 text-sm text-[#526056]">
              Columnas: <strong>Nombre de la Cría</strong>,{' '}
              <strong>Fecha de Nacimiento</strong> y <strong>Madre</strong>.
            </p>

            <div className="mt-4 space-y-1 border-t border-[#EEF2EB] pt-4 text-sm text-[#3A473D]">
              <p>
                Pendientes en el celular:{' '}
                <strong className="font-mono-tabular">{calves.length}</strong>
              </p>
              <p>
                Archivo en Drive:{' '}
                <span className="font-medium">
                  {syncState.calvesFileId
                    ? syncState.calvesOwnerEmail
                      ? `Vinculado (${syncState.calvesOwnerEmail})`
                      : 'Vinculado'
                    : 'Se creará al actualizar'}
                </span>
              </p>
              <p>
                Última actualización en Drive:{' '}
                <span className="font-medium">
                  {formatDateTimeSpanish(syncState.lastCalvesSyncAt)}
                </span>
              </p>
              <p
                className={
                  syncState.calvesPendingSync || calves.length > 0
                    ? 'font-semibold text-amber-800'
                    : 'text-[#2D6A4F]'
                }
              >
                {syncState.calvesPendingSync || calves.length > 0
                  ? 'Hay crías pendientes por subir y limpiar del celular'
                  : 'Memoria del celular limpia'}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => onRequestSync('calves')}
                disabled={!isOnline || isSyncing}
                className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#143325] disabled:opacity-50 whitespace-nowrap"
              >
                <CloudUpload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Actualizar crías</span>
              </button>
              <button
                type="button"
                onClick={onDownloadCalvesExcel}
                disabled={calves.length === 0}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[#D4DBD0] bg-white px-4 text-sm font-semibold text-[#18221B] transition-colors hover:bg-[#F7F8F5] disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Descargar</span>
              </button>
            </div>
            {(syncState.calvesFileId || hasBridge) && (
              <button
                type="button"
                onClick={() => onRequestImport('calves')}
                disabled={!isOnline || isSyncing}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] px-4 text-xs font-semibold text-[#2A362D] transition-colors hover:bg-[#EEF2EB] disabled:opacity-50 whitespace-nowrap"
              >
                <CloudDownload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Traer datos actuales desde Drive</span>
              </button>
            )}
          </div>
        </article>

        {/* Archivo de Gastos (Privado del Propietario) */}
        <article className="flex flex-col justify-between rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E9F2EC] text-[#1B4332]">
                <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
              </div>
              {syncState.expensesWebViewLink && (
                <a
                  href={syncState.expensesWebViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4DBD0] px-3 py-1.5 text-xs font-semibold text-[#1B4332] hover:bg-[#F7F8F5] whitespace-nowrap"
                >
                  <span>Abrir en Drive</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>

            <h3 className="mt-4 text-lg font-bold text-[#18221B]">
              {EXPENSES_EXCEL_FILENAME}
            </h3>
            <p className="mt-1 text-sm text-[#526056]">
              Columnas: <strong>Fecha</strong>, <strong>Gasto</strong> y{' '}
              <strong>Valor ($)</strong>. Exclusivo del propietario.
            </p>

            <div className="mt-4 space-y-1 border-t border-[#EEF2EB] pt-4 text-sm text-[#3A473D]">
              <p>
                Pendientes en el celular:{' '}
                <strong className="font-mono-tabular">
                  {expenses.length}
                </strong>
              </p>
              <p>
                Archivo en Drive:{' '}
                <span className="font-medium">
                  {syncState.expensesFileId
                    ? syncState.expensesOwnerEmail
                      ? `Vinculado (${syncState.expensesOwnerEmail})`
                      : 'Vinculado'
                    : 'Se creará al actualizar'}
                </span>
              </p>
              <p>
                Última actualización en Drive:{' '}
                <span className="font-medium">
                  {formatDateTimeSpanish(syncState.lastExpensesSyncAt)}
                </span>
              </p>
              <p
                className={
                  syncState.expensesPendingSync || expenses.length > 0
                    ? 'font-semibold text-amber-800'
                    : 'text-[#2D6A4F]'
                }
              >
                {syncState.expensesPendingSync || expenses.length > 0
                  ? 'Hay gastos pendientes por subir y limpiar del celular'
                  : 'Memoria del celular limpia'}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => onRequestSync('expenses')}
                disabled={!isOnline || isSyncing}
                className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#143325] disabled:opacity-50 whitespace-nowrap"
              >
                <CloudUpload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Actualizar gastos</span>
              </button>
              <button
                type="button"
                onClick={onDownloadExpensesExcel}
                disabled={expenses.length === 0}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[#D4DBD0] bg-white px-4 text-sm font-semibold text-[#18221B] transition-colors hover:bg-[#F7F8F5] disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Descargar</span>
              </button>
            </div>
            {(syncState.expensesFileId || hasBridge) && (
              <button
                type="button"
                onClick={() => onRequestImport('expenses')}
                disabled={!isOnline || isSyncing}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] px-4 text-xs font-semibold text-[#2A362D] transition-colors hover:bg-[#EEF2EB] disabled:opacity-50 whitespace-nowrap"
              >
                <CloudDownload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Traer datos actuales desde Drive</span>
              </button>
            )}
          </div>
        </article>

        {/* Archivo de Ingresos (Privado del Propietario) */}
        <article className="flex flex-col justify-between rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E9F2EC] text-[#1B4332]">
                <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
              </div>
              {syncState.incomesWebViewLink && (
                <a
                  href={syncState.incomesWebViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4DBD0] px-3 py-1.5 text-xs font-semibold text-[#1B4332] hover:bg-[#F7F8F5] whitespace-nowrap"
                >
                  <span>Abrir en Drive</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>

            <h3 className="mt-4 text-lg font-bold text-[#18221B]">
              {INCOMES_EXCEL_FILENAME}
            </h3>
            <p className="mt-1 text-sm text-[#526056]">
              Columnas: <strong>Fecha</strong>, <strong>Ingreso</strong> y{' '}
              <strong>Valor ($)</strong>. Exclusivo del propietario.
            </p>

            <div className="mt-4 space-y-1 border-t border-[#EEF2EB] pt-4 text-sm text-[#3A473D]">
              <p>
                Pendientes en el celular:{' '}
                <strong className="font-mono-tabular">
                  {incomes.length}
                </strong>
              </p>
              <p>
                Archivo en Drive:{' '}
                <span className="font-medium">
                  {syncState.incomesFileId
                    ? syncState.incomesOwnerEmail
                      ? `Vinculado (${syncState.incomesOwnerEmail})`
                      : 'Vinculado'
                    : 'Se creará al actualizar'}
                </span>
              </p>
              <p>
                Última actualización en Drive:{' '}
                <span className="font-medium">
                  {formatDateTimeSpanish(syncState.lastIncomesSyncAt)}
                </span>
              </p>
              <p
                className={
                  syncState.incomesPendingSync || incomes.length > 0
                    ? 'font-semibold text-amber-800'
                    : 'text-[#2D6A4F]'
                }
              >
                {syncState.incomesPendingSync || incomes.length > 0
                  ? 'Hay ingresos pendientes por subir y limpiar del celular'
                  : 'Memoria del celular limpia'}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => onRequestSync('incomes')}
                disabled={!isOnline || isSyncing}
                className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#143325] disabled:opacity-50 whitespace-nowrap"
              >
                <CloudUpload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Actualizar ingresos</span>
              </button>
              <button
                type="button"
                onClick={onDownloadIncomesExcel}
                disabled={incomes.length === 0}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[#D4DBD0] bg-white px-4 text-sm font-semibold text-[#18221B] transition-colors hover:bg-[#F7F8F5] disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Descargar</span>
              </button>
            </div>
            {(syncState.incomesFileId || hasBridge) && (
              <button
                type="button"
                onClick={() => onRequestImport('incomes')}
                disabled={!isOnline || isSyncing}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] px-4 text-xs font-semibold text-[#2A362D] transition-colors hover:bg-[#EEF2EB] disabled:opacity-50 whitespace-nowrap"
              >
                <CloudDownload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Traer datos actuales desde Drive</span>
              </button>
            )}
          </div>
        </article>

        {/* Archivo de Inversiones (Privado del Propietario) */}
        <article className="flex flex-col justify-between rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E9F2EC] text-[#1B4332]">
                <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
              </div>
              {syncState.investmentsWebViewLink && (
                <a
                  href={syncState.investmentsWebViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4DBD0] px-3 py-1.5 text-xs font-semibold text-[#1B4332] hover:bg-[#F7F8F5] whitespace-nowrap"
                >
                  <span>Abrir en Drive</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>

            <h3 className="mt-4 text-lg font-bold text-[#18221B]">
              {INVESTMENTS_EXCEL_FILENAME}
            </h3>
            <p className="mt-1 text-sm text-[#526056]">
              Columnas: <strong>Fecha</strong>, <strong>Categoría</strong>,{' '}
              <strong>Detalle</strong>, <strong>Valor Compra</strong> y{' '}
              <strong>Apreciación/Depreciación</strong>. Exclusivo del
              propietario.
            </p>

            <div className="mt-4 space-y-1 border-t border-[#EEF2EB] pt-4 text-sm text-[#3A473D]">
              <p>
                Pendientes en el celular:{' '}
                <strong className="font-mono-tabular">
                  {investments.length}
                </strong>
              </p>
              <p>
                Archivo en Drive:{' '}
                <span className="font-medium">
                  {syncState.investmentsFileId
                    ? syncState.investmentsOwnerEmail
                      ? `Vinculado (${syncState.investmentsOwnerEmail})`
                      : 'Vinculado'
                    : 'Se creará al actualizar'}
                </span>
              </p>
              <p>
                Última actualización en Drive:{' '}
                <span className="font-medium">
                  {formatDateTimeSpanish(syncState.lastInvestmentsSyncAt)}
                </span>
              </p>
              <p
                className={
                  syncState.investmentsPendingSync || investments.length > 0
                    ? 'font-semibold text-amber-800'
                    : 'text-[#2D6A4F]'
                }
              >
                {syncState.investmentsPendingSync || investments.length > 0
                  ? 'Hay inversiones pendientes por subir y limpiar del celular'
                  : 'Memoria del celular limpia'}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => onRequestSync('investments')}
                disabled={!isOnline || isSyncing}
                className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#143325] disabled:opacity-50 whitespace-nowrap"
              >
                <CloudUpload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Actualizar inversiones</span>
              </button>
              <button
                type="button"
                onClick={onDownloadInvestmentsExcel}
                disabled={investments.length === 0}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[#D4DBD0] bg-white px-4 text-sm font-semibold text-[#18221B] transition-colors hover:bg-[#F7F8F5] disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Descargar</span>
              </button>
            </div>
            {(syncState.investmentsFileId || hasBridge) && (
              <button
                type="button"
                onClick={() => onRequestImport('investments')}
                disabled={!isOnline || isSyncing}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] px-4 text-xs font-semibold text-[#2A362D] transition-colors hover:bg-[#EEF2EB] disabled:opacity-50 whitespace-nowrap"
              >
                <CloudDownload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Traer datos actuales desde Drive</span>
              </button>
            )}
          </div>
        </article>
      </div>

      {/* Autorización y acceso para trabajadores con otra cuenta */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Flujo del dueño: autorizar trabajadores y compartir enlace */}
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-[#18221B]">
                Autorizar trabajadores desde la app
              </h3>
              <p className="mt-1 text-sm text-[#526056]">
                Autoriza el correo de Google del trabajador para que suba
                registros de leche y vacas desde su celular. Los archivos de
                gastos e ingresos nunca se comparten.
              </p>
            </div>
            {hasAccessToken && hasLinkedFiles && (
              <button
                type="button"
                onClick={onRefreshPermissions}
                disabled={isManagingAccess || !isOnline}
                aria-label="Actualizar lista de permisos"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D4DBD0] text-[#3A473D] hover:bg-[#F7F8F5] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-4 w-4 ${isManagingAccess ? 'animate-spin' : ''}`}
                />
              </button>
            )}
          </div>

          {!hasLinkedFiles && !hasBridge ? (
            <div className="mt-5 rounded-xl border border-[#E2E6DF] bg-[#F7F8F5] p-4 text-sm text-[#3A473D]">
              Activa el enlace directo arriba o crea al menos uno de los archivos
              Excel en Google Drive usando <strong>Guardar y actualizar</strong>.
              Luego podrás copiar el enlace para tus trabajadores aquí mismo.
            </div>
          ) : !hasLinkedFiles && hasBridge ? (
            <div className="mt-5 space-y-3">
              <p className="rounded-xl border border-[#B7D7C2] bg-[#E9F2EC] p-3.5 text-xs font-medium text-[#143325]">
                Con el enlace directo activo, el trabajador no necesita cuenta ni
                autorización de Google. Solo envíale este enlace:
              </p>
              <button
                type="button"
                onClick={onCopyFarmInviteLink}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#1B4332] bg-white px-4 text-xs font-semibold text-[#1B4332] hover:bg-[#E9F2EC] whitespace-nowrap"
              >
                <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Copiar enlace para el trabajador</span>
              </button>
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              <form onSubmit={handleGrantSubmit} className="space-y-2.5">
                <label
                  htmlFor="worker-google-email"
                  className="block text-sm font-semibold text-[#18221B]"
                >
                  Correo de Google del trabajador
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="worker-google-email"
                    type="email"
                    placeholder="trabajador@gmail.com"
                    value={workerEmail}
                    onChange={(e) => {
                      setWorkerEmail(e.target.value);
                      if (emailError) setEmailError(null);
                    }}
                    className="h-12 flex-1 rounded-xl border border-[#CED6CA] bg-[#FBFDF9] px-4 text-sm text-[#18221B] placeholder:text-[#849287] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!isOnline || isManagingAccess}
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 text-sm font-semibold text-white hover:bg-[#143325] disabled:opacity-50 whitespace-nowrap"
                  >
                    <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Autorizar</span>
                  </button>
                </div>
                {emailError && (
                  <p className="text-xs font-medium text-red-700">
                    {emailError}
                  </p>
                )}
              </form>

              <div className="flex flex-col gap-2.5 border-t border-[#EEF2EB] pt-4 sm:flex-row">
                <button
                  type="button"
                  onClick={onCopyFarmInviteLink}
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[#1B4332] bg-white px-4 text-xs font-semibold text-[#1B4332] hover:bg-[#E9F2EC] whitespace-nowrap"
                >
                  <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Copiar enlace para el trabajador</span>
                </button>
                {!anyoneCanWrite && (
                  <button
                    type="button"
                    onClick={onRequestEnableLinkAccess}
                    disabled={!isOnline || isManagingAccess}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] px-4 text-xs font-semibold text-[#2A362D] hover:bg-[#EEF2EB] disabled:opacity-50 whitespace-nowrap"
                  >
                    <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Permitir acceso con enlace</span>
                  </button>
                )}
              </div>

              {(anyoneCanWrite || sharedUsers.length > 0) && (
                <div className="space-y-2 border-t border-[#EEF2EB] pt-4">
                  <p className="text-xs font-semibold text-[#526056]">
                    Personas con acceso a estos archivos
                  </p>
                  {anyoneCanWrite && (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-[#E9F2EC] px-3.5 py-2.5 text-xs text-[#143325]">
                      <span className="font-medium">
                        Cualquier persona con el enlace puede editar
                      </span>
                      {canManageSharing && (
                        <button
                          type="button"
                          onClick={() => {
                            const anyonePerm = permissions.find(
                              (p) => p.type === 'anyone'
                            );
                            if (anyonePerm) onRequestRevokePermission(anyonePerm);
                          }}
                          className="font-semibold text-red-700 hover:underline whitespace-nowrap"
                        >
                          Desactivar
                        </button>
                      )}
                    </div>
                  )}
                  <div className="divide-y divide-[#EEF2EB]">
                    {sharedUsers.map((perm) => (
                      <div
                        key={perm.id}
                        className="flex items-center justify-between gap-3 py-2 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#18221B]">
                            {perm.emailAddress || perm.displayName || 'Usuario'}
                          </p>
                          <p className="text-xs text-[#526056]">
                            {perm.role === 'owner'
                              ? 'Propietario'
                              : perm.role === 'writer'
                                ? 'Puede editar y actualizar'
                                : 'Solo lectura'}
                          </p>
                        </div>
                        {canManageSharing && perm.role !== 'owner' && (
                          <button
                            type="button"
                            onClick={() => onRequestRevokePermission(perm)}
                            aria-label={`Quitar acceso a ${
                              perm.emailAddress || perm.displayName
                            }`}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Flujo del trabajador: encontrar o vincular los archivos compartidos */}
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <h3 className="text-lg font-bold text-[#18221B]">
            Vincular archivos compartidos (Trabajador)
          </h3>
          <p className="mt-1 text-sm text-[#526056]">
            Si estás usando la aplicación desde otra cuenta de Google y el dueño
            ya te dio acceso, busca aquí los archivos compartidos de la finca o
            pega el enlace que te enviaron.
          </p>

          <div className="mt-5 space-y-3">
            <button
              type="button"
              onClick={onDiscoverSharedFiles}
              disabled={!isOnline || isDiscovering}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#1B4332] bg-white px-4 text-sm font-semibold text-[#1B4332] transition-colors hover:bg-[#E9F2EC] disabled:opacity-50 whitespace-nowrap"
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {isDiscovering
                  ? 'Buscando en Drive...'
                  : 'Buscar archivos compartidos conmigo'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowManualLink((prev) => !prev)}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] px-4 text-xs font-semibold text-[#3A473D] hover:bg-[#EEF2EB]"
            >
              <Link2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {showManualLink
                  ? 'Ocultar vinculación manual'
                  : 'Pegar enlace o ID de archivo de Drive'}
              </span>
            </button>

            {showManualLink && (
              <form
                onSubmit={handleManualLinkSubmit}
                className="space-y-3 rounded-xl border border-[#E2E6DF] bg-[#F7F8F5] p-4"
              >
                <div>
                  <label
                    htmlFor="manual-milk-id"
                    className="block text-xs font-semibold text-[#18221B]"
                  >
                    Enlace o ID del Excel de Leche
                  </label>
                  <input
                    id="manual-milk-id"
                    type="text"
                    placeholder="https://drive.google.com/file/d/..."
                    value={manualMilkInput}
                    onChange={(e) => setManualMilkInput(e.target.value)}
                    className="mt-1 h-11 w-full rounded-xl border border-[#CED6CA] bg-white px-3 text-sm text-[#18221B] focus:border-[#1B4332] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="manual-cows-id"
                    className="block text-xs font-semibold text-[#18221B]"
                  >
                    Enlace o ID del Excel de Vacas
                  </label>
                  <input
                    id="manual-cows-id"
                    type="text"
                    placeholder="https://drive.google.com/file/d/..."
                    value={manualCowsInput}
                    onChange={(e) => setManualCowsInput(e.target.value)}
                    className="mt-1 h-11 w-full rounded-xl border border-[#CED6CA] bg-white px-3 text-sm text-[#18221B] focus:border-[#1B4332] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="h-11 w-full rounded-xl bg-[#1B4332] text-sm font-semibold text-white hover:bg-[#143325]"
                >
                  Vincular archivos
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Acción conjunta */}
      <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:flex sm:items-center sm:justify-between sm:gap-4 sm:p-6">
        <div>
          <h3 className="text-base font-bold text-[#18221B]">
            Sincronización completa de la finca
          </h3>
          <p className="mt-0.5 text-sm text-[#526056]">
            Actualiza los archivos Excel de leche, vacas y gastos en Google
            Drive con la información guardada en este teléfono.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onRequestSync('all')}
          disabled={!isOnline || isSyncing}
          className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#143325] disabled:opacity-50 sm:mt-0 sm:w-auto whitespace-nowrap"
        >
          <CloudUpload className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {isSyncing ? 'Sincronizando...' : 'Guardar y actualizar todo'}
          </span>
        </button>
      </div>
    </div>
  );
};

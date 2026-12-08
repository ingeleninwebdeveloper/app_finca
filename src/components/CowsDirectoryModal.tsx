import React, {useMemo, useState} from 'react';
import {
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {CowRecord, LocalCowChange} from '../types';
import {
  describeDaysSince,
  formatDateSpanish,
  formatDateTimeSpanish,
} from '../lib/dates';
import {normalizeCowName} from '../lib/normalize';
import {GoogleSignInButton} from './GoogleSignInButton';

interface CowsDirectoryModalProps {
  open: boolean;
  driveCows: CowRecord[];
  localChanges: LocalCowChange[];
  driveLoaded: boolean;
  isLoading: boolean;
  isOnline: boolean;
  hasAccessToken: boolean;
  isLoggingIn: boolean;
  lastSyncAt?: string;
  onClose: () => void;
  onRefreshFromDrive: () => void;
  onGoogleLogin: () => void;
  onEditCow: (cow: CowRecord) => void;
  onEditLocalCow: (change: LocalCowChange) => void;
  onDeleteDriveCow: (cow: CowRecord) => void;
  onDeleteLocalChange: (change: LocalCowChange) => void;
}

type SortMode = 'name' | 'newest' | 'oldest';

interface OrganizedAnimalRow {
  key: string;
  name: string;
  lastCalvingDate: string;
  source: 'drive' | 'drive-edited' | 'local-new';
  driveCow?: CowRecord;
  localChange?: LocalCowChange;
}

export const CowsDirectoryModal: React.FC<CowsDirectoryModalProps> = ({
  open,
  driveCows,
  localChanges,
  driveLoaded,
  isLoading,
  isOnline,
  hasAccessToken,
  isLoggingIn,
  lastSyncAt,
  onClose,
  onRefreshFromDrive,
  onGoogleLogin,
  onEditCow,
  onEditLocalCow,
  onDeleteDriveCow,
  onDeleteLocalChange,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('name');

  const organizedRows = useMemo(() => {
    const deletedNorms = new Set(
      localChanges
        .filter((c) => c.action === 'delete')
        .map((c) => normalizeCowName(c.name))
    );

    const rows: OrganizedAnimalRow[] = [];
    const matchedLocalIds = new Set<string>();

    for (const cow of driveCows) {
      const cowNorm = normalizeCowName(cow.name);
      if (deletedNorms.has(cowNorm)) continue;

      const pendingEdit = localChanges.find(
        (c) =>
          c.action === 'upsert' &&
          normalizeCowName(c.previousName || c.name) === cowNorm
      );

      if (pendingEdit) {
        matchedLocalIds.add(pendingEdit.id);
        rows.push({
          key: `drive-${cow.id}`,
          name: pendingEdit.name,
          lastCalvingDate: pendingEdit.lastCalvingDate,
          source: 'drive-edited',
          driveCow: cow,
          localChange: pendingEdit,
        });
      } else {
        rows.push({
          key: `drive-${cow.id}`,
          name: cow.name,
          lastCalvingDate: cow.lastCalvingDate,
          source: 'drive',
          driveCow: cow,
        });
      }
    }

    for (const change of localChanges) {
      if (change.action !== 'upsert' || matchedLocalIds.has(change.id)) {
        continue;
      }
      rows.push({
        key: `local-${change.id}`,
        name: change.name,
        lastCalvingDate: change.lastCalvingDate,
        source: 'local-new',
        localChange: change,
      });
    }

    const q = normalizeCowName(searchQuery);
    const filtered = q
      ? rows.filter((row) => normalizeCowName(row.name).includes(q))
      : rows;

    return [...filtered].sort((a, b) => {
      if (sortMode === 'newest') {
        if (!a.lastCalvingDate && !b.lastCalvingDate) return 0;
        if (!a.lastCalvingDate) return 1;
        if (!b.lastCalvingDate) return -1;
        return b.lastCalvingDate.localeCompare(a.lastCalvingDate);
      }
      if (sortMode === 'oldest') {
        if (!a.lastCalvingDate && !b.lastCalvingDate) return 0;
        if (!a.lastCalvingDate) return 1;
        if (!b.lastCalvingDate) return -1;
        return a.lastCalvingDate.localeCompare(b.lastCalvingDate);
      }
      return a.name.localeCompare(b.name, 'es', {sensitivity: 'base'});
    });
  }, [driveCows, localChanges, searchQuery, sortMode]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cows-directory-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-[#E2E6DF] bg-white shadow-2xl sm:rounded-2xl">
        {/* Encabezado de la ventana */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E6DF] px-5 py-4 sm:px-6">
          <div>
            <h2
              id="cows-directory-title"
              className="text-xl font-bold tracking-tight text-[#18221B]"
            >
              Registro de animales
            </h2>
            <p className="mt-0.5 text-xs text-[#526056]">
              <span>
                {organizedRows.length}{' '}
                {organizedRows.length === 1
                  ? 'animal en lista'
                  : 'animales organizados'}
              </span>
              {lastSyncAt && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>
                    Drive actualizado {formatDateTimeSpanish(lastSyncAt)}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasAccessToken && (
              <button
                type="button"
                onClick={onRefreshFromDrive}
                disabled={!isOnline || isLoading}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] px-3 py-1.5 text-xs font-semibold text-[#18221B] hover:bg-[#EEF2EB] disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{isLoading ? 'Cargando...' : 'Actualizar lista'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ventana"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[#526056] hover:bg-[#F1F4EE]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Barra de búsqueda y ordenamiento */}
        <div className="border-b border-[#EEF2EB] bg-[#F7F8F5] px-5 py-3.5 sm:px-6">
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#69786D]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar vaca por nombre..."
                aria-label="Buscar vaca por nombre"
                className="h-11 w-full rounded-xl border border-[#DCE2D8] bg-white pl-10 pr-4 text-sm text-[#18221B] placeholder:text-[#849287] focus:border-[#1B4332] focus:outline-none"
              />
            </div>

            <select
              aria-label="Ordenar lista de animales"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="h-11 rounded-xl border border-[#DCE2D8] bg-white px-3 text-sm font-medium text-[#18221B] focus:border-[#1B4332] focus:outline-none"
            >
              <option value="name">Ordenar: Nombre (A-Z)</option>
              <option value="newest">Parto más reciente</option>
              <option value="oldest">Parto más antiguo</option>
            </select>
          </div>
        </div>

        {/* Contenido organizado */}
        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          {!hasAccessToken && !driveLoaded ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <p className="text-base font-bold text-[#18221B]">
                Conecta Google Drive para ver la lista completa
              </p>
              <p className="mt-1.5 max-w-md text-sm text-[#526056]">
                Inicia sesión con tu cuenta de Google para extraer y organizar
                todos los animales guardados en Drive.
              </p>
              <div className="mt-5">
                <GoogleSignInButton
                  onClick={onGoogleLogin}
                  disabled={!isOnline}
                  loading={isLoggingIn}
                />
              </div>
              {organizedRows.length > 0 && (
                <p className="mt-4 text-xs text-[#526056]">
                  También tienes {organizedRows.length} animal(es) pendiente(s)
                  en el celular.
                </p>
              )}
            </div>
          ) : isLoading && !driveLoaded ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <RefreshCw
                className="h-7 w-7 animate-spin text-[#1B4332]"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm font-semibold text-[#18221B]">
                Extrayendo registro de animales desde Drive...
              </p>
            </div>
          ) : organizedRows.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-base font-semibold text-[#2A362D]">
                {searchQuery
                  ? 'No se encontró ningún animal con ese nombre'
                  : 'No hay animales registrados todavía'}
              </p>
              <p className="mt-1 text-sm text-[#526056]">
                {searchQuery
                  ? 'Intenta con otro nombre o limpia la búsqueda.'
                  : 'Registra una vaca en el formulario para comenzar la lista.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2EB]">
              {/* Encabezado tabular en escritorio */}
              <div className="hidden pb-2.5 text-xs font-semibold text-[#526056] sm:grid sm:grid-cols-12 sm:items-center sm:gap-4">
                <span className="col-span-5">Animal</span>
                <span className="col-span-3">Último parto</span>
                <span className="col-span-2">Tiempo</span>
                <span className="col-span-2 text-right">Acciones</span>
              </div>

              {organizedRows.map((row, idx) => (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-3 py-3.5 sm:grid sm:grid-cols-12 sm:gap-4"
                >
                  <div className="min-w-0 sm:col-span-5">
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-mono-tabular text-xs font-medium text-[#69786D]">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <p className="truncate text-base font-bold text-[#18221B]">
                        {row.name}
                      </p>
                    </div>
                    <p className="mt-0.5 text-xs text-[#526056] sm:hidden">
                      {row.lastCalvingDate ? (
                        <>
                          <span className="font-mono-tabular font-medium text-[#2A362D]">
                            {formatDateSpanish(row.lastCalvingDate)}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{describeDaysSince(row.lastCalvingDate)}</span>
                        </>
                      ) : (
                        <span className="text-[#69786D]">Sin fecha de parto</span>
                      )}
                    </p>
                    {row.source !== 'drive' && (
                      <p className="mt-0.5 text-xs font-semibold text-amber-800">
                        {row.source === 'local-new'
                          ? 'Pendiente en celular por subir a Drive'
                          : 'Edición pendiente por subir a Drive'}
                      </p>
                    )}
                  </div>

                  <div className="hidden font-mono-tabular text-sm font-medium text-[#2A362D] sm:col-span-3 sm:block">
                    {row.lastCalvingDate
                      ? formatDateSpanish(row.lastCalvingDate)
                      : 'Sin fecha'}
                  </div>

                  <div className="hidden text-sm text-[#526056] sm:col-span-2 sm:block">
                    {row.lastCalvingDate
                      ? describeDaysSince(row.lastCalvingDate)
                      : '—'}
                  </div>

                  <div className="flex shrink-0 items-center justify-end gap-1 sm:col-span-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (row.driveCow) {
                          onEditCow(row.driveCow);
                        } else if (row.localChange) {
                          onEditLocalCow(row.localChange);
                        }
                        onClose();
                      }}
                      aria-label={`Editar ${row.name}`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-[#3A473D] transition-colors hover:bg-[#EEF2EB]"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (row.driveCow) {
                          onDeleteDriveCow(row.driveCow);
                        } else if (row.localChange) {
                          onDeleteLocalChange(row.localChange);
                        }
                      }}
                      aria-label={`Eliminar ${row.name}`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-red-700 transition-colors hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pie de ventana */}
        <div className="flex items-center justify-between gap-4 border-t border-[#E2E6DF] bg-[#F7F8F5] px-5 py-3.5 sm:px-6">
          <p className="text-xs text-[#526056]">
            Al editar o eliminar aquí puedes actualizar Drive directamente.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-xl bg-[#1B4332] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#143325] whitespace-nowrap"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};

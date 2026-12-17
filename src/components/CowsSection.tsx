import React, {useEffect, useMemo, useState} from 'react';
import {
  ChevronDown,
  ChevronUp,
  CloudDownload,
  CloudUpload,
  Download,
  HardDrive,
  ListOrdered,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import type {CowRecord, DriveSyncState, LocalCowChange} from '../types';
import {
  describeDaysSince,
  formatDateSpanish,
  formatDateTimeSpanish,
  getTodayLocalISO,
} from '../lib/dates';
import {normalizeCowName} from '../lib/normalize';

interface CowsSectionProps {
  localChanges: LocalCowChange[];
  driveCows: CowRecord[];
  driveLoaded: boolean;
  isLoadingDrive: boolean;
  syncState: DriveSyncState;
  isOnline: boolean;
  isSyncing: boolean;
  hasAccessToken: boolean;
  isWorkerMode: boolean;
  cowToEdit?: {cow?: CowRecord; local?: LocalCowChange; token: number} | null;
  onSaveLocal: (input: {
    localId?: string;
    previousName?: string;
    name: string;
    lastCalvingDate: string;
  }) => void;
  onSaveAndUpdateDrive: (input?: {
    localId?: string;
    previousName?: string;
    name: string;
    lastCalvingDate: string;
  }) => void;
  onDeleteLocalChange: (change: LocalCowChange) => void;
  onDeleteDriveCow: (cow: CowRecord) => void;
  onLoadDriveCows: () => void;
  onOpenDirectoryModal: () => void;
  onDownloadLocalExcel: () => void;
}

type SortMode = 'name' | 'newest' | 'oldest';

export const CowsSection: React.FC<CowsSectionProps> = ({
  localChanges,
  driveCows,
  driveLoaded,
  isLoadingDrive,
  syncState,
  isOnline,
  isSyncing,
  hasAccessToken,
  isWorkerMode,
  cowToEdit,
  onSaveLocal,
  onSaveAndUpdateDrive,
  onDeleteLocalChange,
  onDeleteDriveCow,
  onLoadDriveCows,
  onOpenDirectoryModal,
  onDownloadLocalExcel,
}) => {
  const todayISO = getTodayLocalISO();
  const [editingLocalId, setEditingLocalId] = useState<string | null>(null);
  const [editingPreviousName, setEditingPreviousName] = useState<string | null>(
    null
  );
  const [nameInput, setNameInput] = useState('');
  const [calvingDateInput, setCalvingDateInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('name');
  const [showDriveList, setShowDriveList] = useState(false);

  const isEditing = Boolean(editingLocalId || editingPreviousName);

  // Construimos la lista efectiva combinada de animales visibles para validación y listado
  const deletedNormNames = useMemo(() => {
    return new Set(
      localChanges
        .filter((c) => c.action === 'delete')
        .map((c) => normalizeCowName(c.name))
    );
  }, [localChanges]);

  const filteredDriveCows = useMemo(() => {
    const q = normalizeCowName(searchQuery);
    const activeDrive = driveCows.filter(
      (c) => !deletedNormNames.has(normalizeCowName(c.name))
    );
    const list = q
      ? activeDrive.filter((c) => normalizeCowName(c.name).includes(q))
      : activeDrive;

    return [...list].sort((a, b) => {
      if (sortMode === 'newest') {
        return b.lastCalvingDate.localeCompare(a.lastCalvingDate);
      }
      if (sortMode === 'oldest') {
        return a.lastCalvingDate.localeCompare(b.lastCalvingDate);
      }
      return a.name.localeCompare(b.name, 'es', {sensitivity: 'base'});
    });
  }, [driveCows, deletedNormNames, searchQuery, sortMode]);

  const filteredLocalUpserts = useMemo(() => {
    const q = normalizeCowName(searchQuery);
    const upserts = localChanges.filter((c) => c.action === 'upsert');
    return q
      ? upserts.filter((c) => normalizeCowName(c.name).includes(q))
      : upserts;
  }, [localChanges, searchQuery]);

  const resetForm = () => {
    setEditingLocalId(null);
    setEditingPreviousName(null);
    setNameInput('');
    setCalvingDateInput('');
    setErrorMsg(null);
  };

  const findDuplicateCowName = (candidateName: string): string | null => {
    const candidateNorm = normalizeCowName(candidateName);
    const editingPrevNorm = editingPreviousName
      ? normalizeCowName(editingPreviousName)
      : null;

    for (const change of localChanges) {
      if (change.action !== 'upsert') continue;
      if (editingLocalId && change.id === editingLocalId) continue;
      if (normalizeCowName(change.name) === candidateNorm) {
        return change.name;
      }
    }

    for (const cow of driveCows) {
      const cowNorm = normalizeCowName(cow.name);
      if (deletedNormNames.has(cowNorm)) continue;
      if (editingPrevNorm && cowNorm === editingPrevNorm) continue;
      if (cowNorm === candidateNorm) {
        return cow.name;
      }
    }

    return null;
  };

  const validateInput = () => {
    const cleanName = nameInput.trim();
    if (!cleanName) {
      setErrorMsg('Escribe el nombre de la vaca.');
      return null;
    }

    const existingDuplicate = findDuplicateCowName(cleanName);
    if (existingDuplicate) {
      setErrorMsg(
        `El animal "${existingDuplicate}" ya está registrado. No se puede volver a registrar con el mismo nombre.`
      );
      return null;
    }

    const trimmedDate = calvingDateInput.trim();
    if (trimmedDate && !/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
      setErrorMsg('Selecciona una fecha válida de parto o déjala vacía.');
      return null;
    }

    setErrorMsg(null);
    return {
      localId: editingLocalId || undefined,
      previousName: editingPreviousName || undefined,
      name: cleanName,
      lastCalvingDate: trimmedDate,
    };
  };

  const handleSaveOnly = (e: React.FormEvent) => {
    e.preventDefault();
    const valid = validateInput();
    if (!valid) return;
    onSaveLocal(valid);
    resetForm();
  };

  const handleSaveAndSync = () => {
    const hasDraft =
      nameInput.trim().length > 0 || calvingDateInput.trim().length > 0;
    if (hasDraft || isEditing) {
      const valid = validateInput();
      if (!valid) return;
      onSaveAndUpdateDrive(valid);
      resetForm();
    } else {
      onSaveAndUpdateDrive(undefined);
    }
  };

  const handleEditLocal = (change: LocalCowChange) => {
    setEditingLocalId(change.id);
    setEditingPreviousName(change.previousName || null);
    setNameInput(change.name);
    setCalvingDateInput(change.lastCalvingDate);
    setErrorMsg(null);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleEditDriveCow = (cow: CowRecord) => {
    const matchingLocal = localChanges.find(
      (c) =>
        c.action === 'upsert' &&
        normalizeCowName(c.previousName || c.name) === normalizeCowName(cow.name)
    );
    setEditingLocalId(matchingLocal ? matchingLocal.id : null);
    setEditingPreviousName(cow.name);
    setNameInput(matchingLocal ? matchingLocal.name : cow.name);
    setCalvingDateInput(
      matchingLocal ? matchingLocal.lastCalvingDate : cow.lastCalvingDate
    );
    setErrorMsg(null);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  useEffect(() => {
    if (!cowToEdit) return;
    if (cowToEdit.cow) {
      handleEditDriveCow(cowToEdit.cow);
    } else if (cowToEdit.local) {
      handleEditLocal(cowToEdit.local);
    }
  }, [cowToEdit?.token]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* Formulario de vaca */}
      <section
        aria-labelledby="cow-form-heading"
        className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6 lg:col-span-5"
      >
        <div>
          <h2
            id="cow-form-heading"
            className="text-xl font-bold tracking-tight text-[#18221B]"
          >
            {isEditing ? 'Editar vaca registrada' : 'Registrar nueva vaca'}
          </h2>
          <p className="mt-1 text-sm text-[#526056]">
            {editingPreviousName
              ? `Editando animal de Drive: "${editingPreviousName}".`
              : 'Ingresa el nombre y, si lo tienes, la última fecha de parto (opcional). Si ya existe, la app te avisará para evitar duplicados.'}
          </p>
        </div>

        <form onSubmit={handleSaveOnly} className="mt-6 space-y-5">
          <div>
            <label
              htmlFor="cow-name"
              className="block text-sm font-semibold text-[#18221B]"
            >
              Nombre de la vaca
            </label>
            <input
              id="cow-name"
              type="text"
              placeholder="Ej. Mariposa"
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              className="mt-2 h-12 w-full rounded-xl border border-[#CED6CA] bg-[#FBFDF9] px-4 text-base font-medium text-[#18221B] placeholder:text-sm placeholder:font-normal placeholder:text-[#849287] focus:border-[#1B4332] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="cow-calving-date"
                className="block text-sm font-semibold text-[#18221B]"
              >
                Última fecha de parto (opcional)
              </label>
              {calvingDateInput && (
                <button
                  type="button"
                  onClick={() => setCalvingDateInput('')}
                  className="text-xs font-semibold text-[#526056] hover:text-[#18221B] hover:underline"
                >
                  Quitar fecha
                </button>
              )}
            </div>
            <input
              id="cow-calving-date"
              type="date"
              max={todayISO}
              value={calvingDateInput}
              onChange={(e) => {
                setCalvingDateInput(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              className="font-mono-tabular mt-2 h-12 w-full rounded-xl border border-[#CED6CA] bg-[#FBFDF9] px-4 text-sm font-semibold text-[#18221B] focus:border-[#1B4332] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
            />
            {calvingDateInput ? (
              <p className="mt-1.5 text-xs text-[#526056]">
                {formatDateSpanish(calvingDateInput)}
                <span aria-hidden="true"> · </span>
                <span>{describeDaysSince(calvingDateInput)}</span>
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-[#69786D]">
                Puedes dejar este campo vacío si aún no tiene parto registrado.
              </p>
            )}
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-800"
            >
              {errorMsg}
            </p>
          )}

          <div className="space-y-2.5 pt-1">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="submit"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[#1B4332] bg-white px-4 text-sm font-semibold text-[#1B4332] transition-colors hover:bg-[#E9F2EC] active:scale-[0.99] whitespace-nowrap"
              >
                <HardDrive className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Guardar</span>
              </button>

              <button
                type="button"
                onClick={handleSaveAndSync}
                disabled={isSyncing}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#143325] active:scale-[0.99] disabled:opacity-60 whitespace-nowrap"
              >
                <CloudUpload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {isSyncing ? 'Actualizando...' : 'Guardar y actualizar'}
                </span>
              </button>
            </div>

            {isEditing && (
              <button
                type="button"
                onClick={resetForm}
                className="h-11 w-full rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] text-sm font-semibold text-[#3A473D] hover:bg-[#EEF2EB]"
              >
                Cancelar edición
              </button>
            )}
          </div>
        </form>

        {!isWorkerMode && (
          <div className="mt-5 border-t border-[#EEF2EB] pt-4">
            <button
              type="button"
              onClick={onOpenDirectoryModal}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] px-4 text-sm font-semibold text-[#18221B] transition-colors hover:bg-[#EEF2EB]"
            >
              <ListOrdered className="h-4 w-4 text-[#1B4332]" aria-hidden="true" />
              <span>Ver registro de animales</span>
            </button>
          </div>
        )}
      </section>

      {/* Panel derecho: Pendientes en celular + Lista extraída de Drive */}
      <div className="space-y-6 lg:col-span-7">
        {/* Pendientes en memoria del celular */}
        <section className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-bold text-[#18221B]">
                Cambios pendientes en el celular ({localChanges.length})
              </h3>
              <p className="mt-0.5 text-xs text-[#526056]">
                {localChanges.length === 0
                  ? 'Memoria del celular limpia · Los animales actualizados ya están en Drive.'
                  : 'Se borrarán automáticamente del celular cuando presiones Actualizar en Drive.'}
              </p>
            </div>
            {localChanges.length > 0 && (
              <button
                type="button"
                onClick={() => onSaveAndUpdateDrive(undefined)}
                disabled={isSyncing || !isOnline}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1B4332] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#143325] disabled:opacity-50 whitespace-nowrap"
              >
                <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Subir y limpiar celular</span>
              </button>
            )}
          </div>

          {localChanges.length > 0 && (
            <div className="mt-4 divide-y divide-[#EEF2EB] border-t border-[#EEF2EB]">
              {filteredLocalUpserts.map((change) => (
                <div
                  key={change.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#18221B]">
                      {change.name}
                    </p>
                    <p className="mt-0.5 text-xs text-[#526056]">
                      <span>
                        {change.previousName
                          ? `Edición pendiente (antes "${change.previousName}")`
                          : 'Nuevo pendiente por subir'}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono-tabular">
                        Parto:{' '}
                        {change.lastCalvingDate
                          ? formatDateSpanish(change.lastCalvingDate)
                          : 'Sin fecha'}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleEditLocal(change)}
                      aria-label={`Editar ${change.name}`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-[#3A473D] hover:bg-[#EEF2EB]"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLocalChange(change)}
                      aria-label={`Quitar pendiente ${change.name}`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}

              {localChanges
                .filter((c) => c.action === 'delete')
                .map((change) => (
                  <div
                    key={change.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-red-800 line-through">
                        {change.name}
                      </p>
                      <p className="text-xs text-[#526056]">
                        Eliminación pendiente por aplicar en Drive
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteLocalChange(change)}
                      className="h-10 rounded-lg border border-[#D4DBD0] px-3 text-xs font-semibold text-[#3A473D] hover:bg-[#F7F8F5] whitespace-nowrap"
                    >
                      Deshacer
                    </button>
                  </div>
                ))}
            </div>
          )}
        </section>

        {/* Lista completa extraída de Google Drive (solo Propietario) */}
        {!isWorkerMode && (
          <section
            aria-labelledby="cows-list-heading"
            className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6"
          >
          <div
            className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${
              showDriveList ? 'border-b border-[#EEF2EB] pb-4' : ''
            }`}
          >
            <div>
              <h2
                id="cows-list-heading"
                className="text-lg font-bold text-[#18221B]"
              >
                Animales registrados en Drive ({filteredDriveCows.length})
              </h2>
              <p className="mt-0.5 text-xs text-[#526056]">
                {syncState.lastCowsSyncAt
                  ? `Última sincronización: ${formatDateTimeSpanish(
                      syncState.lastCowsSyncAt
                    )}`
                  : 'Extrae la lista directamente desde el archivo Excel de Google Drive.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowDriveList((prev) => !prev)}
                aria-expanded={showDriveList}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#1B4332] bg-[#E9F2EC] px-3.5 py-2 text-xs font-semibold text-[#1B4332] hover:bg-[#dcebe1] whitespace-nowrap"
              >
                {showDriveList ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{showDriveList ? 'Ocultar lista' : 'Desplegar lista'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenDirectoryModal}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#1B4332] bg-white px-3.5 py-2 text-xs font-semibold text-[#1B4332] hover:bg-[#E9F2EC] whitespace-nowrap"
              >
                <ListOrdered className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Abrir ventana de lista</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!driveLoaded) setShowDriveList(true);
                  onLoadDriveCows();
                }}
                disabled={!isOnline || isLoadingDrive}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1B4332] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#143325] disabled:opacity-50 whitespace-nowrap"
              >
                {isLoadingDrive ? (
                  <RefreshCw
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <CloudDownload className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {isLoadingDrive
                    ? 'Extrayendo...'
                    : driveLoaded
                      ? 'Actualizar vista'
                      : 'Ver animales del Drive'}
                </span>
              </button>

              {(driveCows.length > 0 || localChanges.length > 0) && (
                <button
                  type="button"
                  onClick={onDownloadLocalExcel}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4DBD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#2A362D] hover:bg-[#F7F8F5] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Descargar Excel</span>
                </button>
              )}
            </div>
          </div>

          {!showDriveList ? (
            <p className="mt-3 text-xs text-[#526056]">
              Lista oculta para mantener la página compacta. Pulsa{' '}
              <strong>Desplegar lista</strong> cuando quieras ver las vacas
              registradas.
            </p>
          ) : (
            <>
              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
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
                    className="h-11 w-full rounded-xl border border-[#DCE2D8] bg-[#F7F8F5] pl-10 pr-4 text-sm text-[#18221B] placeholder:text-[#849287] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                  />
                </div>

                <select
                  aria-label="Ordenar vacas"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="h-11 rounded-xl border border-[#DCE2D8] bg-[#F7F8F5] px-3 text-sm font-medium text-[#18221B] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                >
                  <option value="name">Ordenar: Nombre (A-Z)</option>
                  <option value="newest">Parto más reciente</option>
                  <option value="oldest">Parto más antiguo</option>
                </select>
              </div>

          {!driveLoaded ? (
            <div className="py-10 text-center">
              <p className="text-base font-semibold text-[#2A362D]">
                {hasAccessToken
                  ? 'Consulta los animales guardados en Google Drive'
                  : 'Conecta Google Drive para ver los animales registrados'}
              </p>
              <p className="mx-auto mt-1 max-w-md text-sm text-[#526056]">
                Los animales actualizados se borran del celular para no llenar tu
                memoria. Presiona{' '}
                <strong>Ver animales del Drive</strong> para verlos, editarlos o
                eliminarlos.
              </p>
            </div>
          ) : filteredDriveCows.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-base font-semibold text-[#2A362D]">
                {driveCows.length === 0
                  ? 'El archivo de vacas en Drive aún no tiene registros'
                  : 'No se encontró ninguna vaca con ese nombre'}
              </p>
              <p className="mt-1 text-sm text-[#526056]">
                {driveCows.length === 0
                  ? 'Registra la primera vaca con el formulario y presiona Guardar y actualizar.'
                  : 'Limpia el campo de búsqueda para ver todo el listado.'}
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#EEF2EB]">
              {filteredDriveCows.map((cow) => {
                const pendingEdit = localChanges.find(
                  (c) =>
                    c.action === 'upsert' &&
                    normalizeCowName(c.previousName || c.name) ===
                      normalizeCowName(cow.name)
                );

                return (
                  <div
                    key={cow.id}
                    className="flex items-center justify-between gap-3 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold text-[#18221B]">
                        {pendingEdit ? pendingEdit.name : cow.name}
                      </p>
                      <p className="mt-0.5 text-sm text-[#526056]">
                        {(() => {
                          const effectiveDate = pendingEdit
                            ? pendingEdit.lastCalvingDate
                            : cow.lastCalvingDate;
                          if (!effectiveDate) {
                            return (
                              <span className="text-[#69786D]">
                                Sin fecha de parto registrada
                              </span>
                            );
                          }
                          return (
                            <>
                              <span>Último parto: </span>
                              <span className="font-mono-tabular font-medium text-[#2A362D]">
                                {formatDateSpanish(effectiveDate)}
                              </span>
                              <span aria-hidden="true"> · </span>
                              <span>{describeDaysSince(effectiveDate)}</span>
                            </>
                          );
                        })()}
                        {pendingEdit && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="font-semibold text-amber-800">
                              Editado en celular (pendiente)
                            </span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleEditDriveCow(cow)}
                        aria-label={`Editar ${cow.name}`}
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-[#3A473D] transition-colors hover:bg-[#EEF2EB]"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDriveCow(cow)}
                        aria-label={`Eliminar ${cow.name}`}
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-red-700 transition-colors hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
            </>
          )}
          </section>
        )}
      </div>
    </div>
  );
};

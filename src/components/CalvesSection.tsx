import React, {useMemo, useState} from 'react';
import {
  Baby,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  CloudUpload,
  Download,
  HardDrive,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  CalfRecord,
  CowRecord,
  DriveSyncState,
  LocalCalfChange,
  LocalCowChange,
} from '../types';
import {
  describeDaysSince,
  formatDateSpanish,
  formatDateTimeSpanish,
  getTodayLocalISO,
} from '../lib/dates';
import {normalizeCowName} from '../lib/normalize';

interface CalvesSectionProps {
  localChanges: LocalCalfChange[];
  driveCalves: CalfRecord[];
  driveCows: CowRecord[];
  localCowChanges: LocalCowChange[];
  driveLoaded: boolean;
  isLoadingDrive: boolean;
  syncState: DriveSyncState;
  isOnline: boolean;
  isSyncing: boolean;
  hasAccessToken: boolean;
  isWorkerMode: boolean;
  onSaveLocal: (input: {
    localId?: string;
    previousName?: string;
    name: string;
    birthDate: string;
    motherName?: string;
  }) => void;
  onSaveAndUpdateDrive: (input?: {
    localId?: string;
    previousName?: string;
    name: string;
    birthDate: string;
    motherName?: string;
  }) => void;
  onDeleteLocalChange: (change: LocalCalfChange) => void;
  onDeleteDriveCalf: (calf: CalfRecord) => void;
  onLoadDriveCalves: () => void;
  onDownloadLocalExcel: () => void;
}

type SortMode = 'newest' | 'oldest' | 'name';

export const CalvesSection: React.FC<CalvesSectionProps> = ({
  localChanges,
  driveCalves,
  driveCows,
  localCowChanges,
  driveLoaded,
  isLoadingDrive,
  syncState,
  isOnline,
  isSyncing,
  hasAccessToken,
  isWorkerMode,
  onSaveLocal,
  onSaveAndUpdateDrive,
  onDeleteLocalChange,
  onDeleteDriveCalf,
  onLoadDriveCalves,
  onDownloadLocalExcel,
}) => {
  const todayISO = getTodayLocalISO();
  const [editingLocalId, setEditingLocalId] = useState<string | null>(null);
  const [editingPreviousName, setEditingPreviousName] = useState<string | null>(
    null
  );
  const [nameInput, setNameInput] = useState('');
  const [birthDateInput, setBirthDateInput] = useState('');
  const [motherInput, setMotherInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [showDriveList, setShowDriveList] = useState(false);

  const isEditing = Boolean(editingLocalId || editingPreviousName);

  const motherSuggestions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const cow of driveCows) {
      const norm = normalizeCowName(cow.name);
      if (norm && !seen.has(norm)) seen.set(norm, cow.name);
    }
    for (const change of localCowChanges) {
      if (change.action !== 'upsert') continue;
      const norm = normalizeCowName(change.name);
      if (norm && !seen.has(norm)) seen.set(norm, change.name);
    }
    return Array.from(seen.values()).sort((a, b) =>
      a.localeCompare(b, 'es', {sensitivity: 'base'})
    );
  }, [driveCows, localCowChanges]);

  const deletedNormNames = useMemo(() => {
    return new Set(
      localChanges
        .filter((c) => c.action === 'delete')
        .map((c) => normalizeCowName(c.name))
    );
  }, [localChanges]);

  const filteredDriveCalves = useMemo(() => {
    const q = normalizeCowName(searchQuery);
    const activeDrive = driveCalves.filter(
      (c) => !deletedNormNames.has(normalizeCowName(c.name))
    );
    const list = q
      ? activeDrive.filter(
          (c) =>
            normalizeCowName(c.name).includes(q) ||
            normalizeCowName(c.motherName || '').includes(q)
        )
      : activeDrive;

    return [...list].sort((a, b) => {
      if (sortMode === 'newest') {
        return b.birthDate.localeCompare(a.birthDate);
      }
      if (sortMode === 'oldest') {
        return a.birthDate.localeCompare(b.birthDate);
      }
      return a.name.localeCompare(b.name, 'es', {sensitivity: 'base'});
    });
  }, [driveCalves, deletedNormNames, searchQuery, sortMode]);

  const filteredLocalUpserts = useMemo(() => {
    const q = normalizeCowName(searchQuery);
    const upserts = localChanges.filter((c) => c.action === 'upsert');
    return q
      ? upserts.filter(
          (c) =>
            normalizeCowName(c.name).includes(q) ||
            normalizeCowName(c.motherName || '').includes(q)
        )
      : upserts;
  }, [localChanges, searchQuery]);

  const resetForm = () => {
    setEditingLocalId(null);
    setEditingPreviousName(null);
    setNameInput('');
    setBirthDateInput('');
    setMotherInput('');
    setErrorMsg(null);
  };

  const findDuplicateCalfName = (candidateName: string): string | null => {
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

    for (const calf of driveCalves) {
      const calfNorm = normalizeCowName(calf.name);
      if (deletedNormNames.has(calfNorm)) continue;
      if (editingPrevNorm && calfNorm === editingPrevNorm) continue;
      if (calfNorm === candidateNorm) {
        return calf.name;
      }
    }

    return null;
  };

  const validateInput = () => {
    const cleanName = nameInput.trim();
    if (!cleanName) {
      setErrorMsg('Escribe el nombre o identificación de la cría.');
      return null;
    }

    const duplicate = findDuplicateCalfName(cleanName);
    if (duplicate) {
      setErrorMsg(
        `La cría "${duplicate}" ya está registrada. Usa otro nombre o identificación.`
      );
      return null;
    }

    const trimmedDate = birthDateInput.trim();
    if (!trimmedDate || !/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
      setErrorMsg('Selecciona la fecha de nacimiento de la cría.');
      return null;
    }

    const cleanMother = motherInput.trim();
    setErrorMsg(null);
    return {
      localId: editingLocalId || undefined,
      previousName: editingPreviousName || undefined,
      name: cleanName,
      birthDate: trimmedDate,
      motherName: cleanMother || undefined,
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
      nameInput.trim().length > 0 ||
      birthDateInput.trim().length > 0 ||
      motherInput.trim().length > 0;
    if (hasDraft || isEditing) {
      const valid = validateInput();
      if (!valid) return;
      onSaveAndUpdateDrive(valid);
      resetForm();
    } else {
      onSaveAndUpdateDrive(undefined);
    }
  };

  const handleEditLocal = (change: LocalCalfChange) => {
    setEditingLocalId(change.id);
    setEditingPreviousName(change.previousName || null);
    setNameInput(change.name);
    setBirthDateInput(change.birthDate);
    setMotherInput(change.motherName || '');
    setErrorMsg(null);
    document
      .getElementById('calf-form-heading')
      ?.scrollIntoView({behavior: 'smooth', block: 'start'});
  };

  const handleEditDriveCalf = (calf: CalfRecord) => {
    const matchingLocal = localChanges.find(
      (c) =>
        c.action === 'upsert' &&
        normalizeCowName(c.previousName || c.name) ===
          normalizeCowName(calf.name)
    );
    setEditingLocalId(matchingLocal ? matchingLocal.id : null);
    setEditingPreviousName(calf.name);
    setNameInput(matchingLocal ? matchingLocal.name : calf.name);
    setBirthDateInput(matchingLocal ? matchingLocal.birthDate : calf.birthDate);
    setMotherInput(
      matchingLocal ? matchingLocal.motherName || '' : calf.motherName || ''
    );
    setErrorMsg(null);
    document
      .getElementById('calf-form-heading')
      ?.scrollIntoView({behavior: 'smooth', block: 'start'});
  };

  return (
    <div
      id="registro-crias"
      className="space-y-4 border-t border-[#DCE2D8] pt-6"
    >
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E9F2EC] text-[#1B4332]">
          <Baby className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-lg font-bold tracking-tight text-[#18221B]">
            Registro de crías
          </h2>
          <p className="text-xs text-[#526056]">
            Registra cada ternero o cría nacida en la finca con su fecha de
            nacimiento.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Formulario de crías */}
        <section
          aria-labelledby="calf-form-heading"
          className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6 lg:col-span-5"
        >
          <div>
            <h3
              id="calf-form-heading"
              className="text-xl font-bold tracking-tight text-[#18221B]"
            >
              {isEditing ? 'Editar cría registrada' : 'Registrar nueva cría'}
            </h3>
            <p className="mt-1 text-sm text-[#526056]">
              {editingPreviousName
                ? `Editando cría de Drive: "${editingPreviousName}".`
                : 'Ingresa el nombre o código de la cría y su fecha de nacimiento.'}
            </p>
          </div>

          <form onSubmit={handleSaveOnly} className="mt-6 space-y-5">
            <div>
              <label
                htmlFor="calf-name"
                className="block text-sm font-semibold text-[#18221B]"
              >
                Nombre o identificación de la cría
              </label>
              <input
                id="calf-name"
                type="text"
                placeholder="Ej. Ternero Lucero"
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
                  htmlFor="calf-birth-date"
                  className="block text-sm font-semibold text-[#18221B]"
                >
                  Fecha de nacimiento
                </label>
                {birthDateInput !== todayISO && (
                  <button
                    type="button"
                    onClick={() => {
                      setBirthDateInput(todayISO);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    className="text-xs font-semibold text-[#1B4332] hover:underline"
                  >
                    Nació hoy
                  </button>
                )}
              </div>
              <input
                id="calf-birth-date"
                type="date"
                max={todayISO}
                value={birthDateInput}
                onChange={(e) => {
                  setBirthDateInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                className="font-mono-tabular mt-2 h-12 w-full rounded-xl border border-[#CED6CA] bg-[#FBFDF9] px-4 text-sm font-semibold text-[#18221B] focus:border-[#1B4332] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
              />
              {birthDateInput && (
                <p className="mt-1.5 text-xs text-[#526056]">
                  {formatDateSpanish(birthDateInput)}
                  <span aria-hidden="true"> · </span>
                  <span>{describeDaysSince(birthDateInput)}</span>
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="calf-mother"
                className="block text-sm font-semibold text-[#18221B]"
              >
                Madre (opcional)
              </label>
              <input
                id="calf-mother"
                type="text"
                list="calves-mothers-list"
                placeholder="Ej. Mariposa"
                value={motherInput}
                onChange={(e) => setMotherInput(e.target.value)}
                className="mt-2 h-12 w-full rounded-xl border border-[#CED6CA] bg-[#FBFDF9] px-4 text-base font-medium text-[#18221B] placeholder:text-sm placeholder:font-normal placeholder:text-[#849287] focus:border-[#1B4332] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
              />
              {motherSuggestions.length > 0 && (
                <datalist id="calves-mothers-list">
                  {motherSuggestions.map((mother) => (
                    <option key={mother} value={mother} />
                  ))}
                </datalist>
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
                  <CloudUpload
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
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
        </section>

        {/* Panel derecho: Crías pendientes + Crías en Drive (solo Propietario) */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-bold text-[#18221B]">
                  Crías pendientes en el celular ({localChanges.length})
                </h3>
                <p className="mt-0.5 text-xs text-[#526056]">
                  {localChanges.length === 0
                    ? 'Memoria del celular limpia · Las crías subidas ya están en Drive.'
                    : 'Se borrarán automáticamente del celular cuando actualices Drive.'}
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
                          Nacimiento:{' '}
                          <span className="font-mono-tabular font-medium text-[#2A362D]">
                            {formatDateSpanish(change.birthDate)}
                          </span>
                        </span>
                        {change.motherName && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>Madre: {change.motherName}</span>
                          </>
                        )}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleEditLocal(change)}
                        aria-label={`Editar cría ${change.name}`}
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-[#3A473D] hover:bg-[#EEF2EB]"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLocalChange(change)}
                        aria-label={`Quitar cría pendiente ${change.name}`}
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

          {!isWorkerMode && (
            <section
              aria-labelledby="calves-list-heading"
              className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6"
            >
              <div
                className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${
                  showDriveList ? 'border-b border-[#EEF2EB] pb-4' : ''
                }`}
              >
                <div>
                  <h3
                    id="calves-list-heading"
                    className="text-lg font-bold text-[#18221B]"
                  >
                    Crías registradas en Drive ({filteredDriveCalves.length})
                  </h3>
                  <p className="mt-0.5 text-xs text-[#526056]">
                    {syncState.lastCalvesSyncAt
                      ? `Última sincronización: ${formatDateTimeSpanish(
                          syncState.lastCalvesSyncAt
                        )}`
                      : 'Consulta las crías guardadas en Google Drive.'}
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
                    <span>
                      {showDriveList ? 'Ocultar lista' : 'Desplegar lista'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!driveLoaded) setShowDriveList(true);
                      onLoadDriveCalves();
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
                      <CloudDownload
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      {isLoadingDrive
                        ? 'Extrayendo...'
                        : driveLoaded
                          ? 'Actualizar vista'
                          : 'Ver crías del Drive'}
                    </span>
                  </button>

                  {(driveCalves.length > 0 || localChanges.length > 0) && (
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
                  <strong>Desplegar lista</strong> cuando quieras ver las crías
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
                        placeholder="Buscar cría por nombre o madre..."
                        aria-label="Buscar cría por nombre o madre"
                        className="h-11 w-full rounded-xl border border-[#DCE2D8] bg-[#F7F8F5] pl-10 pr-4 text-sm text-[#18221B] placeholder:text-[#849287] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <select
                      aria-label="Ordenar crías"
                      value={sortMode}
                      onChange={(e) => setSortMode(e.target.value as SortMode)}
                      className="h-11 rounded-xl border border-[#DCE2D8] bg-[#F7F8F5] px-3 text-sm font-medium text-[#18221B] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                    >
                      <option value="newest">Nacimiento más reciente</option>
                      <option value="oldest">Nacimiento más antiguo</option>
                      <option value="name">Ordenar: Nombre (A-Z)</option>
                    </select>
                  </div>

              {!driveLoaded ? (
                <div className="py-10 text-center">
                  <p className="text-base font-semibold text-[#2A362D]">
                    {hasAccessToken
                      ? 'Consulta las crías guardadas en Google Drive'
                      : 'Conecta Google Drive para ver las crías registradas'}
                  </p>
                  <p className="mx-auto mt-1 max-w-md text-sm text-[#526056]">
                    Presiona <strong>Ver crías del Drive</strong> para ver,
                    editar o eliminar los registros de nacimiento.
                  </p>
                </div>
              ) : filteredDriveCalves.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-base font-semibold text-[#2A362D]">
                    {driveCalves.length === 0
                      ? 'El registro de crías en Drive aún no tiene datos'
                      : 'No se encontró ninguna cría con ese filtro'}
                  </p>
                  <p className="mt-1 text-sm text-[#526056]">
                    {driveCalves.length === 0
                      ? 'Registra la primera cría en el formulario y presiona Guardar y actualizar.'
                      : 'Limpia el campo de búsqueda para ver todo el listado.'}
                  </p>
                </div>
              ) : (
                <div className="mt-4 divide-y divide-[#EEF2EB]">
                  {filteredDriveCalves.map((calf) => {
                    const pendingEdit = localChanges.find(
                      (c) =>
                        c.action === 'upsert' &&
                        normalizeCowName(c.previousName || c.name) ===
                          normalizeCowName(calf.name)
                    );
                    const effectiveBirth = pendingEdit
                      ? pendingEdit.birthDate
                      : calf.birthDate;
                    const effectiveMother = pendingEdit
                      ? pendingEdit.motherName
                      : calf.motherName;

                    return (
                      <div
                        key={calf.id}
                        className="flex items-center justify-between gap-3 py-3.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-base font-bold text-[#18221B]">
                            {pendingEdit ? pendingEdit.name : calf.name}
                          </p>
                          <p className="mt-0.5 text-sm text-[#526056]">
                            <span>Nacimiento: </span>
                            <span className="font-mono-tabular font-medium text-[#2A362D]">
                              {formatDateSpanish(effectiveBirth)}
                            </span>
                            <span aria-hidden="true"> · </span>
                            <span>{describeDaysSince(effectiveBirth)}</span>
                            {effectiveMother && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span>Madre: {effectiveMother}</span>
                              </>
                            )}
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
                            onClick={() => handleEditDriveCalf(calf)}
                            aria-label={`Editar cría ${calf.name}`}
                            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#3A473D] transition-colors hover:bg-[#EEF2EB]"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteDriveCalf(calf)}
                            aria-label={`Eliminar cría ${calf.name}`}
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
    </div>
  );
};

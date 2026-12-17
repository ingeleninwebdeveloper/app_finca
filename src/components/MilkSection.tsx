import React, {useMemo, useState} from 'react';
import {
  Banknote,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  CloudUpload,
  Download,
  Droplets,
  HardDrive,
  Pencil,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type {DriveSyncState, LocalMilkChange, MilkRecord} from '../types';
import {
  formatDateSpanish,
  formatDateTimeSpanish,
  formatMonthYearSpanish,
  getCurrentYearMonth,
  getTodayLocalISO,
} from '../lib/dates';
import {loadSavedMilkPrice, saveMilkPrice} from '../lib/storage';

function formatCOP(value: number): string {
  return `$${Math.round(value).toLocaleString('es-CO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

interface MilkSectionProps {
  localChanges: LocalMilkChange[];
  driveRecords: MilkRecord[];
  driveLoaded: boolean;
  isLoadingDrive: boolean;
  syncState: DriveSyncState;
  isOnline: boolean;
  isSyncing: boolean;
  isWorkerMode: boolean;
  onSaveLocal: (input: {
    localId?: string;
    date: string;
    liters: number;
    usesCurrentDate: boolean;
  }) => void;
  onSaveAndUpdateDrive: (input?: {
    localId?: string;
    date: string;
    liters: number;
    usesCurrentDate: boolean;
  }) => void;
  onDeleteLocalChange: (change: LocalMilkChange) => void;
  onDeleteDriveRecord: (record: MilkRecord) => void;
  onLoadDriveMilk: () => void;
  onDownloadLocalExcel: () => void;
}

export const MilkSection: React.FC<MilkSectionProps> = ({
  localChanges,
  driveRecords,
  driveLoaded,
  isLoadingDrive,
  syncState,
  isOnline,
  isSyncing,
  isWorkerMode,
  onSaveLocal,
  onSaveAndUpdateDrive,
  onDeleteLocalChange,
  onDeleteDriveRecord,
  onLoadDriveMilk,
  onDownloadLocalExcel,
}) => {
  const todayISO = getTodayLocalISO();
  const currentMonth = getCurrentYearMonth();
  const [editingLocalId, setEditingLocalId] = useState<string | null>(null);
  const [litersInput, setLitersInput] = useState('');
  const [usesCurrentDate, setUsesCurrentDate] = useState<boolean>(true);
  const [customDate, setCustomDate] = useState<string>(todayISO);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchDate, setSearchDate] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [showDriveHistory, setShowDriveHistory] = useState<boolean>(false);
  const [milkPricePerLiter, setMilkPricePerLiter] = useState<number>(() =>
    loadSavedMilkPrice()
  );
  const [isEditingPrice, setIsEditingPrice] = useState<boolean>(false);
  const [priceDraft, setPriceDraft] = useState<string>(() =>
    String(loadSavedMilkPrice())
  );

  const effectiveDate = usesCurrentDate ? getTodayLocalISO() : customDate;

  const localUpserts = useMemo(
    () =>
      [...localChanges]
        .filter((c) => c.action === 'upsert')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [localChanges]
  );

  const sortedDriveRecords = useMemo(() => {
    const filtered = driveRecords.filter((r) => {
      if (selectedMonth !== 'all' && r.date.slice(0, 7) !== selectedMonth) {
        return false;
      }
      if (searchDate && !r.date.includes(searchDate)) {
        return false;
      }
      return true;
    });
    return [...filtered].sort((a, b) => {
      const cmp = b.date.localeCompare(a.date);
      if (cmp !== 0) return cmp;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [driveRecords, searchDate, selectedMonth]);

  const stats = useMemo(() => {
    const today = getTodayLocalISO();
    const combined = [
      ...(isWorkerMode
        ? []
        : driveRecords.map((r) => ({date: r.date, liters: r.liters}))),
      ...localUpserts.map((r) => ({date: r.date, liters: r.liters})),
    ];

    const todayLiters = combined
      .filter((r) => r.date === today)
      .reduce((sum, r) => sum + r.liters, 0);

    const totalLiters = combined.reduce((sum, r) => sum + r.liters, 0);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    const sevenDaysISO = `${sevenDaysAgo.getFullYear()}-${String(
      sevenDaysAgo.getMonth() + 1
    ).padStart(2, '0')}-${String(sevenDaysAgo.getDate()).padStart(2, '0')}`;

    const weekLiters = combined
      .filter((r) => r.date >= sevenDaysISO && r.date <= today)
      .reduce((sum, r) => sum + r.liters, 0);

    return {todayLiters, weekLiters, totalLiters};
  }, [driveRecords, isWorkerMode, localUpserts]);

  const monthlyMilkSummary = useMemo(() => {
    if (isWorkerMode) return [];
    const map = new Map<
      string,
      {month: string; liters: number; count: number; income: number}
    >();

    const ensureMonth = (month: string) => {
      if (!month || !/^\d{4}-\d{2}$/.test(month)) return null;
      let entry = map.get(month);
      if (!entry) {
        entry = {month, liters: 0, count: 0, income: 0};
        map.set(month, entry);
      }
      return entry;
    };

    ensureMonth(currentMonth);

    for (const r of driveRecords) {
      const entry = ensureMonth(r.date.slice(0, 7));
      if (entry) {
        entry.liters += r.liters;
        entry.count += 1;
      }
    }
    for (const r of localUpserts) {
      const entry = ensureMonth(r.date.slice(0, 7));
      if (entry) {
        entry.liters += r.liters;
        entry.count += 1;
      }
    }

    return Array.from(map.values())
      .map((item) => ({
        ...item,
        income: Math.round(item.liters * milkPricePerLiter),
      }))
      .sort((a, b) => b.month.localeCompare(a.month));
  }, [
    currentMonth,
    driveRecords,
    isWorkerMode,
    localUpserts,
    milkPricePerLiter,
  ]);

  const currentMonthStats = useMemo(() => {
    return (
      monthlyMilkSummary.find((m) => m.month === currentMonth) || {
        month: currentMonth,
        liters: 0,
        count: 0,
        income: 0,
      }
    );
  }, [currentMonth, monthlyMilkSummary]);

  const handleSaveMilkPrice = (e: React.FormEvent) => {
    e.preventDefault();
    if (isWorkerMode) return;
    const parsed = Number(priceDraft.replace(/\s+/g, '').replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const rounded = Math.round(parsed);
    setMilkPricePerLiter(rounded);
    setPriceDraft(String(rounded));
    saveMilkPrice(rounded);
    setIsEditingPrice(false);
  };

  const resetForm = () => {
    setEditingLocalId(null);
    setLitersInput('');
    setUsesCurrentDate(true);
    setCustomDate(getTodayLocalISO());
    setErrorMsg(null);
  };

  const validateInput = () => {
    const normalized = litersInput.replace(',', '.').trim();
    const parsed = Number(normalized);
    if (!normalized || Number.isNaN(parsed) || parsed <= 0) {
      setErrorMsg('Ingresa una cantidad válida de litros mayor a 0.');
      return null;
    }
    if (!effectiveDate || !/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
      setErrorMsg('Selecciona una fecha válida para el registro de leche.');
      return null;
    }
    setErrorMsg(null);
    return {
      localId: editingLocalId || undefined,
      date: effectiveDate,
      liters: Math.round(parsed * 100) / 100,
      usesCurrentDate,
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
    const hasDraft = litersInput.trim().length > 0;
    if (hasDraft || editingLocalId) {
      const valid = validateInput();
      if (!valid) return;
      onSaveAndUpdateDrive(valid);
      resetForm();
    } else {
      onSaveAndUpdateDrive(undefined);
    }
  };

  const handleStartEditLocal = (record: LocalMilkChange) => {
    setEditingLocalId(record.id);
    setLitersInput(String(record.liters));
    const isToday =
      record.date === getTodayLocalISO() && record.usesCurrentDate;
    setUsesCurrentDate(isToday);
    setCustomDate(record.date);
    setErrorMsg(null);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* Formulario de registro diario */}
      <section
        aria-labelledby="milk-form-heading"
        className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6 lg:col-span-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="milk-form-heading"
              className="text-xl font-bold tracking-tight text-[#18221B]"
            >
              {editingLocalId
                ? 'Editar registro pendiente'
                : 'Registrar leche vendida'}
            </h2>
            <p className="mt-1 text-sm text-[#526056]">
              Guarda en el celular sin internet o sube a Drive para liberar la
              memoria del teléfono.
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E9F2EC] text-[#1B4332]">
            <Droplets className="h-5 w-5" aria-hidden="true" />
          </div>
        </div>

        <form onSubmit={handleSaveOnly} className="mt-6 space-y-5">
          <div>
            <label
              htmlFor="milk-liters"
              className="block text-sm font-semibold text-[#18221B]"
            >
              Litros de leche vendidos
            </label>
            <div className="relative mt-2">
              <input
                id="milk-liters"
                type="number"
                inputMode="decimal"
                step="any"
                min="0.1"
                placeholder="Ej. 145.5"
                value={litersInput}
                onChange={(e) => {
                  setLitersInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                className="font-mono-tabular h-12 w-full rounded-xl border border-[#CED6CA] bg-[#FBFDF9] px-4 pr-16 text-lg font-semibold text-[#18221B] placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:text-[#849287] focus:border-[#1B4332] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
              />
              <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm font-semibold text-[#526056]">
                Litros
              </span>
            </div>
          </div>

          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold text-[#18221B]">
              ¿Los litros corresponden a la fecha de hoy?
            </legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setUsesCurrentDate(true)}
                aria-pressed={usesCurrentDate}
                className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  usesCurrentDate
                    ? 'border-[#1B4332] bg-[#1B4332] text-white'
                    : 'border-[#D4DBD0] bg-[#F7F8F5] text-[#2A362D] hover:bg-[#EEF2EB]'
                }`}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Sí, es de hoy</span>
              </button>
              <button
                type="button"
                onClick={() => setUsesCurrentDate(false)}
                aria-pressed={!usesCurrentDate}
                className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  !usesCurrentDate
                    ? 'border-[#1B4332] bg-[#1B4332] text-white'
                    : 'border-[#D4DBD0] bg-[#F7F8F5] text-[#2A362D] hover:bg-[#EEF2EB]'
                }`}
              >
                <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>No, otra fecha</span>
              </button>
            </div>

            {usesCurrentDate ? (
              <div className="rounded-xl border border-[#E2E6DF] bg-[#F7F8F5] px-4 py-3 text-sm text-[#3A473D]">
                <span>Fecha automática: </span>
                <strong className="font-mono-tabular text-[#18221B]">
                  {formatDateSpanish(todayISO)}
                </strong>
                <span className="text-[#69786D]"> ({todayISO})</span>
              </div>
            ) : (
              <div className="pt-1">
                <label
                  htmlFor="milk-custom-date"
                  className="block text-xs font-semibold text-[#526056]"
                >
                  Selecciona la fecha de la venta
                </label>
                <input
                  id="milk-custom-date"
                  type="date"
                  value={customDate}
                  max={todayISO}
                  onChange={(e) => {
                    setCustomDate(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  className="font-mono-tabular mt-1.5 h-12 w-full rounded-xl border border-[#CED6CA] bg-[#FBFDF9] px-4 text-sm font-semibold text-[#18221B] focus:border-[#1B4332] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
                />
              </div>
            )}
          </fieldset>

          {errorMsg && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800"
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

            {editingLocalId && (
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

      {/* Resumen, pendientes en celular e historial de Drive */}
      <section
        aria-labelledby="milk-history-heading"
        className="space-y-4 lg:col-span-7"
      >
        {/* Métricas rápidas */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-[#E2E6DF] bg-white p-4">
            <p className="text-xs font-medium text-[#526056]">Hoy</p>
            <p className="font-mono-tabular mt-1 text-xl font-bold text-[#18221B] sm:text-2xl">
              {stats.todayLiters.toLocaleString('es-CO', {
                maximumFractionDigits: 1,
              })}{' '}
              <span className="text-xs font-medium text-[#526056]">L</span>
            </p>
          </div>
          <div className="rounded-2xl border border-[#E2E6DF] bg-white p-4">
            <p className="text-xs font-medium text-[#526056]">Últimos 7 días</p>
            <p className="font-mono-tabular mt-1 text-xl font-bold text-[#18221B] sm:text-2xl">
              {stats.weekLiters.toLocaleString('es-CO', {
                maximumFractionDigits: 1,
              })}{' '}
              <span className="text-xs font-medium text-[#526056]">L</span>
            </p>
          </div>
          <div className="rounded-2xl border border-[#E2E6DF] bg-white p-4">
            <p className="text-xs font-medium text-[#526056]">
              {isWorkerMode ? 'Pendiente por subir' : 'Total cargado'}
            </p>
            <p className="font-mono-tabular mt-1 text-xl font-bold text-[#18221B] sm:text-2xl">
              {stats.totalLiters.toLocaleString('es-CO', {
                maximumFractionDigits: 1,
              })}{' '}
              <span className="text-xs font-medium text-[#526056]">L</span>
            </p>
          </div>
        </div>

        {/* Pendientes en memoria del celular */}
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-bold text-[#18221B]">
                Pendientes en memoria del celular ({localChanges.length})
              </h3>
              <p className="mt-0.5 text-xs text-[#526056]">
                {localChanges.length === 0
                  ? 'Memoria del celular limpia · Todos los registros subidos ya fueron liberados.'
                  : 'Se borrarán automáticamente del celular al actualizar Drive.'}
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

          {localUpserts.length > 0 && (
            <div className="mt-4 divide-y divide-[#EEF2EB] border-t border-[#EEF2EB]">
              {localUpserts.map((record) => (
                <div
                  key={record.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono-tabular text-base font-bold text-[#18221B]">
                        {record.liters.toLocaleString('es-CO', {
                          minimumFractionDigits: 0,
                          maximumFractionDigits: 2,
                        })}{' '}
                        L
                      </span>
                      <span aria-hidden="true" className="text-[#849287]">
                        ·
                      </span>
                      <span className="font-mono-tabular text-sm font-medium text-[#3A473D]">
                        {formatDateSpanish(record.date)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#69786D]">
                      Pendiente por subir a Drive
                      <span aria-hidden="true"> · </span>
                      <span>
                        {record.usesCurrentDate
                          ? 'Fecha automática'
                          : 'Fecha manual'}
                      </span>
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleStartEditLocal(record)}
                      aria-label={`Editar registro pendiente del ${record.date}`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-[#3A473D] hover:bg-[#EEF2EB]"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLocalChange(record)}
                      aria-label={`Eliminar registro pendiente del ${record.date}`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Ingresos económicos mensuales por venta de leche (solo Propietario) */}
        {!isWorkerMode && (
          <div className="rounded-2xl border border-[#D4E6DA] bg-white p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E9F2EC] text-[#1B4332]">
                  <Banknote className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#18221B]">
                    Ingresos económicos por venta de leche mensual
                  </h3>
                  <p className="mt-0.5 text-xs text-[#526056]">
                    Solo visible para el propietario
                    <span aria-hidden="true"> · </span>
                    Valor por litro:{' '}
                    <strong className="font-mono-tabular text-[#1B4332]">
                      {formatCOP(milkPricePerLiter)}
                    </strong>
                    <span aria-hidden="true"> · </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPriceDraft(String(milkPricePerLiter));
                        setIsEditingPrice((prev) => !prev);
                      }}
                      className="font-semibold text-[#1B4332] underline hover:text-[#143325]"
                    >
                      {isEditingPrice ? 'Cancelar' : 'Cambiar valor'}
                    </button>
                  </p>
                </div>
              </div>

              {selectedMonth !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedMonth('all')}
                  className="self-start rounded-lg border border-[#D4DBD0] bg-[#F7F8F5] px-3 py-1.5 text-xs font-semibold text-[#1B4332] hover:bg-[#EEF2EB]"
                >
                  Ver todos los meses
                </button>
              )}
            </div>

            {isEditingPrice && (
              <form
                onSubmit={handleSaveMilkPrice}
                className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#DCE2D8] bg-[#F7F8F5] p-3"
              >
                <label
                  htmlFor="milk-price-input"
                  className="text-xs font-semibold text-[#18221B]"
                >
                  Precio por litro ($):
                </label>
                <input
                  id="milk-price-input"
                  type="number"
                  min="1"
                  step="any"
                  value={priceDraft}
                  onChange={(e) => setPriceDraft(e.target.value)}
                  className="font-mono-tabular h-9 w-28 rounded-lg border border-[#CED6CA] bg-white px-2.5 text-sm font-semibold text-[#18221B] focus:border-[#1B4332] focus:outline-none"
                />
                <button
                  type="submit"
                  className="h-9 rounded-lg bg-[#1B4332] px-3 text-xs font-semibold text-white hover:bg-[#143325]"
                >
                  Aplicar
                </button>
              </form>
            )}

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#D4E6DA] bg-[#F4FAF6] p-3.5">
                <p className="text-xs font-semibold text-[#2D6A4F]">
                  {formatMonthYearSpanish(currentMonth)} (mes actual)
                </p>
                <p className="font-mono-tabular mt-1 text-xl font-bold text-[#1B4332]">
                  {formatCOP(currentMonthStats.income)}
                </p>
                <p className="mt-0.5 text-xs text-[#526056]">
                  <span className="font-mono-tabular font-semibold">
                    {currentMonthStats.liters.toLocaleString('es-CO', {
                      maximumFractionDigits: 1,
                    })}{' '}
                    L
                  </span>{' '}
                  × {formatCOP(milkPricePerLiter)}
                </p>
              </div>

              <div className="rounded-xl border border-[#E2E6DF] bg-[#F7F8F5] p-3.5">
                <p className="text-xs font-semibold text-[#526056]">
                  Total acumulado cargado
                </p>
                <p className="font-mono-tabular mt-1 text-xl font-bold text-[#18221B]">
                  {formatCOP(stats.totalLiters * milkPricePerLiter)}
                </p>
                <p className="mt-0.5 text-xs text-[#526056]">
                  <span className="font-mono-tabular font-semibold">
                    {stats.totalLiters.toLocaleString('es-CO', {
                      maximumFractionDigits: 1,
                    })}{' '}
                    L
                  </span>{' '}
                  en {monthlyMilkSummary.length}{' '}
                  {monthlyMilkSummary.length === 1 ? 'mes' : 'meses'}
                </p>
              </div>
            </div>

            <div className="mt-4 divide-y divide-[#EEF2EB] rounded-xl border border-[#E2E6DF]">
              {monthlyMilkSummary.map((item) => {
                const active = selectedMonth === item.month;
                return (
                  <button
                    key={item.month}
                    type="button"
                    onClick={() =>
                      setSelectedMonth((prev) =>
                        prev === item.month ? 'all' : item.month
                      )
                    }
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                      active ? 'bg-[#E9F2EC]' : 'bg-white hover:bg-[#F7F8F5]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#18221B]">
                        {formatMonthYearSpanish(item.month)}
                      </p>
                      <p className="mt-0.5 text-xs text-[#526056]">
                        <span className="font-mono-tabular font-semibold">
                          {item.liters.toLocaleString('es-CO', {
                            maximumFractionDigits: 1,
                          })}{' '}
                          L
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>
                          {item.count}{' '}
                          {item.count === 1 ? 'registro' : 'registros'}
                        </span>
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="font-mono-tabular text-base font-bold text-[#1B4332]">
                        {formatCOP(item.income)}
                      </p>
                      <p className="text-[11px] text-[#69786D]">
                        {active ? 'Mostrando este mes' : 'Ver detalle'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Historial extraído desde Google Drive (solo Propietario) */}
        {!isWorkerMode && (
          <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div
            className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${
              showDriveHistory ? 'border-b border-[#EEF2EB] pb-4' : ''
            }`}
          >
            <div>
              <h2
                id="milk-history-heading"
                className="text-lg font-bold text-[#18221B]"
              >
                Historial en Google Drive ({sortedDriveRecords.length})
              </h2>
              <p className="mt-0.5 text-xs text-[#526056]">
                {syncState.lastMilkSyncAt
                  ? `Última actualización: ${formatDateTimeSpanish(
                      syncState.lastMilkSyncAt
                    )}`
                  : 'Consulta los registros guardados directamente en el Excel de Drive.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowDriveHistory((prev) => !prev)}
                aria-expanded={showDriveHistory}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#1B4332] bg-[#E9F2EC] px-3.5 py-2 text-xs font-semibold text-[#1B4332] hover:bg-[#dcebe1] whitespace-nowrap"
              >
                {showDriveHistory ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {showDriveHistory ? 'Ocultar lista' : 'Desplegar lista'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!driveLoaded) setShowDriveHistory(true);
                  onLoadDriveMilk();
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
                    ? 'Cargando...'
                    : driveLoaded
                      ? 'Actualizar vista'
                      : 'Ver registros del Drive'}
                </span>
              </button>

              {(driveRecords.length > 0 || localUpserts.length > 0) && (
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

          {!showDriveHistory ? (
            <p className="mt-3 text-xs text-[#526056]">
              Lista oculta para mantener la página compacta. Pulsa{' '}
              <strong>Desplegar lista</strong> cuando quieras ver los registros
              diarios de leche.
            </p>
          ) : (
            <>

          {driveRecords.length > 0 && (
            <div className="mt-4">
              <label htmlFor="milk-filter-date" className="sr-only">
                Filtrar por fecha
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="milk-filter-date"
                  type="date"
                  value={searchDate}
                  onChange={(e) => setSearchDate(e.target.value)}
                  className="font-mono-tabular h-11 flex-1 rounded-xl border border-[#DCE2D8] bg-[#F7F8F5] px-3.5 text-sm text-[#18221B] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                />
                {searchDate && (
                  <button
                    type="button"
                    onClick={() => setSearchDate('')}
                    className="h-11 rounded-xl border border-[#D4DBD0] px-3.5 text-xs font-semibold text-[#3A473D] hover:bg-[#EEF2EB] whitespace-nowrap"
                  >
                    Ver todos
                  </button>
                )}
              </div>
            </div>
          )}

          {!driveLoaded ? (
            <div className="py-10 text-center">
              <p className="text-base font-semibold text-[#2A362D]">
                Historial almacenado en Google Drive
              </p>
              <p className="mx-auto mt-1 max-w-md text-sm text-[#526056]">
                Los registros actualizados se borran del celular. Presiona{' '}
                <strong>Ver registros del Drive</strong> cuando quieras consultar
                el Excel completo.
              </p>
            </div>
          ) : sortedDriveRecords.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-base font-semibold text-[#2A362D]">
                {driveRecords.length === 0
                  ? 'Aún no hay registros de leche en Drive'
                  : selectedMonth !== 'all'
                    ? `No hay registros en ${formatMonthYearSpanish(selectedMonth)}`
                    : 'No hay registros para esa fecha'}
              </p>
              <p className="mt-1 text-sm text-[#526056]">
                {driveRecords.length === 0
                  ? 'Registra los litros del día y presiona Guardar y actualizar.'
                  : 'Prueba limpiando el filtro para ver todo el historial.'}
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#EEF2EB]">
              {sortedDriveRecords.map((record) => (
                <div
                  key={record.id}
                  className="flex items-center justify-between gap-3 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono-tabular text-base font-bold text-[#18221B]">
                        {record.liters.toLocaleString('es-CO', {
                          minimumFractionDigits: 0,
                          maximumFractionDigits: 2,
                        })}{' '}
                        L
                      </span>
                      <span aria-hidden="true" className="text-[#849287]">
                        ·
                      </span>
                      <span className="font-mono-tabular text-sm font-medium text-[#3A473D]">
                        {formatDateSpanish(record.date)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#69786D]">
                      Guardado en Excel de Drive
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono-tabular">{record.date}</span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteDriveRecord(record)}
                    aria-label={`Eliminar registro del ${record.date} en Drive`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-red-700 transition-colors hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
            </>
          )}
          </div>
        )}
      </section>
    </div>
  );
};

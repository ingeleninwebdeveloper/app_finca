import React, {useMemo, useState} from 'react';
import {
  CloudDownload,
  CloudUpload,
  Download,
  HardDrive,
  Pencil,
  Receipt,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  type DriveSyncState,
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type ExpenseRecord,
  type LocalExpenseChange,
} from '../types';
import {
  formatDateSpanish,
  formatDateTimeSpanish,
  getTodayLocalISO,
} from '../lib/dates';

interface ExpensesSectionProps {
  localChanges: LocalExpenseChange[];
  driveRecords: ExpenseRecord[];
  driveLoaded: boolean;
  isLoadingDrive: boolean;
  syncState: DriveSyncState;
  isOnline: boolean;
  isSyncing: boolean;
  onSaveLocal: (input: {
    localId?: string;
    date: string;
    category: ExpenseCategory;
    customName?: string;
    concept: string;
    amount: number;
  }) => void;
  onSaveAndUpdateDrive: (input?: {
    localId?: string;
    date: string;
    category: ExpenseCategory;
    customName?: string;
    concept: string;
    amount: number;
  }) => void;
  onDeleteLocalChange: (change: LocalExpenseChange) => void;
  onDeleteDriveRecord: (record: ExpenseRecord) => void;
  onLoadDriveExpenses: () => void;
  onDownloadLocalExcel: () => void;
}

function formatCOP(value: number): string {
  return `$${value.toLocaleString('es-CO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export const ExpensesSection: React.FC<ExpensesSectionProps> = ({
  localChanges,
  driveRecords,
  driveLoaded,
  isLoadingDrive,
  syncState,
  isOnline,
  isSyncing,
  onSaveLocal,
  onSaveAndUpdateDrive,
  onDeleteLocalChange,
  onDeleteDriveRecord,
  onLoadDriveExpenses,
  onDownloadLocalExcel,
}) => {
  const todayISO = getTodayLocalISO();
  const [editingLocalId, setEditingLocalId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] =
    useState<ExpenseCategory | null>(null);
  const [customNameInput, setCustomNameInput] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [dateInput, setDateInput] = useState(todayISO);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const localUpserts = useMemo(
    () =>
      [...localChanges]
        .filter((c) => c.action === 'upsert')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [localChanges]
  );

  const sortedDriveRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? driveRecords.filter(
          (r) =>
            r.concept.toLowerCase().includes(q) || r.date.includes(q)
        )
      : driveRecords;
    return [...filtered].sort((a, b) => {
      const cmp = b.date.localeCompare(a.date);
      if (cmp !== 0) return cmp;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [driveRecords, searchQuery]);

  const stats = useMemo(() => {
    const today = getTodayLocalISO();
    const combined = [
      ...driveRecords.map((r) => ({date: r.date, amount: r.amount})),
      ...localUpserts.map((r) => ({date: r.date, amount: r.amount})),
    ];

    const todayTotal = combined
      .filter((r) => r.date === today)
      .reduce((sum, r) => sum + r.amount, 0);

    const totalAmount = combined.reduce((sum, r) => sum + r.amount, 0);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    const sevenDaysISO = `${sevenDaysAgo.getFullYear()}-${String(
      sevenDaysAgo.getMonth() + 1
    ).padStart(2, '0')}-${String(sevenDaysAgo.getDate()).padStart(2, '0')}`;

    const weekTotal = combined
      .filter((r) => r.date >= sevenDaysISO && r.date <= today)
      .reduce((sum, r) => sum + r.amount, 0);

    return {todayTotal, weekTotal, totalAmount};
  }, [driveRecords, localUpserts]);

  const resetForm = () => {
    setEditingLocalId(null);
    setSelectedCategory(null);
    setCustomNameInput('');
    setAmountInput('');
    setDateInput(getTodayLocalISO());
    setErrorMsg(null);
  };

  const validateInput = () => {
    if (!selectedCategory) {
      setErrorMsg('Selecciona el tipo de gasto.');
      return null;
    }

    let concept: string = selectedCategory;
    let customName: string | undefined;
    if (selectedCategory === 'Otra') {
      const cleanCustom = customNameInput.trim();
      if (!cleanCustom) {
        setErrorMsg('Escribe cuál es el gasto en el campo correspondiente.');
        return null;
      }
      concept = cleanCustom;
      customName = cleanCustom;
    }

    const normalizedAmount = amountInput
      .replace(/\s+/g, '')
      .replace(',', '.')
      .trim();
    const parsedAmount = Number(normalizedAmount);
    if (!normalizedAmount || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('Ingresa un valor válido del gasto mayor a 0.');
      return null;
    }

    if (!dateInput || !/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
      setErrorMsg('Selecciona una fecha válida para el gasto.');
      return null;
    }

    setErrorMsg(null);
    return {
      localId: editingLocalId || undefined,
      date: dateInput,
      category: selectedCategory,
      customName,
      concept,
      amount: Math.round(parsedAmount * 100) / 100,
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
      selectedCategory !== null ||
      customNameInput.trim().length > 0 ||
      amountInput.trim().length > 0;

    if (hasDraft || editingLocalId) {
      const valid = validateInput();
      if (!valid) return;
      onSaveAndUpdateDrive(valid);
      resetForm();
    } else {
      onSaveAndUpdateDrive(undefined);
    }
  };

  const handleStartEditLocal = (record: LocalExpenseChange) => {
    setEditingLocalId(record.id);
    setSelectedCategory(record.category);
    setCustomNameInput(
      record.category === 'Otra'
        ? record.customName || record.concept
        : ''
    );
    setAmountInput(String(record.amount));
    setDateInput(record.date);
    setErrorMsg(null);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* Formulario de gastos de la finca */}
      <section
        aria-labelledby="expenses-form-heading"
        className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6 lg:col-span-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="expenses-form-heading"
              className="text-xl font-bold tracking-tight text-[#18221B]"
            >
              {editingLocalId ? 'Editar gasto pendiente' : 'Registrar gasto'}
            </h2>
            <p className="mt-1 text-sm text-[#526056]">
              Selecciona el concepto del gasto para ingresar su valor. Solo
              visible para el propietario.
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E9F2EC] text-[#1B4332]">
            <Receipt className="h-5 w-5" aria-hidden="true" />
          </div>
        </div>

        <form onSubmit={handleSaveOnly} className="mt-6 space-y-5">
          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold text-[#18221B]">
              Tipo de gasto
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {EXPENSE_CATEGORIES.map((category) => {
                const active = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(category);
                      if (category !== 'Otra') {
                        setCustomNameInput('');
                      }
                      if (errorMsg) setErrorMsg(null);
                    }}
                    aria-pressed={active}
                    className={`flex min-h-[46px] items-center justify-center rounded-xl border px-3 py-2 text-center text-sm font-semibold transition-colors ${
                      category === 'Otra' ? 'col-span-2' : ''
                    } ${
                      active
                        ? 'border-[#1B4332] bg-[#1B4332] text-white'
                        : 'border-[#D4DBD0] bg-[#F7F8F5] text-[#2A362D] hover:bg-[#EEF2EB]'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {selectedCategory === 'Otra' && (
            <div>
              <label
                htmlFor="expense-custom-name"
                className="block text-sm font-semibold text-[#18221B]"
              >
                ¿Cuál gasto?
              </label>
              <input
                id="expense-custom-name"
                type="text"
                placeholder="Ej. Reparación cerca eléctrica"
                value={customNameInput}
                onChange={(e) => {
                  setCustomNameInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                className="mt-2 h-12 w-full rounded-xl border border-[#CED6CA] bg-[#FBFDF9] px-4 text-base font-medium text-[#18221B] placeholder:text-sm placeholder:font-normal placeholder:text-[#849287] focus:border-[#1B4332] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
              />
            </div>
          )}

          {selectedCategory && (
            <>
              <div>
                <label
                  htmlFor="expense-amount"
                  className="block text-sm font-semibold text-[#18221B]"
                >
                  Valor del gasto ($)
                </label>
                <div className="relative mt-2">
                  <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-base font-bold text-[#526056]">
                    $
                  </span>
                  <input
                    id="expense-amount"
                    type="number"
                    inputMode="decimal"
                    step="100"
                    min="1"
                    placeholder="Ej. 120000"
                    value={amountInput}
                    onChange={(e) => {
                      setAmountInput(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    className="font-mono-tabular h-12 w-full rounded-xl border border-[#CED6CA] bg-[#FBFDF9] pl-9 pr-4 text-lg font-semibold text-[#18221B] placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:text-[#849287] focus:border-[#1B4332] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="expense-date"
                  className="block text-sm font-semibold text-[#18221B]"
                >
                  Fecha del gasto
                </label>
                <input
                  id="expense-date"
                  type="date"
                  max={todayISO}
                  value={dateInput}
                  onChange={(e) => {
                    setDateInput(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  className="font-mono-tabular mt-2 h-12 w-full rounded-xl border border-[#CED6CA] bg-[#FBFDF9] px-4 text-sm font-semibold text-[#18221B] focus:border-[#1B4332] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
                />
              </div>
            </>
          )}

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

            {(editingLocalId || selectedCategory !== null) && (
              <button
                type="button"
                onClick={resetForm}
                className="h-11 w-full rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] text-sm font-semibold text-[#3A473D] hover:bg-[#EEF2EB]"
              >
                {editingLocalId ? 'Cancelar edición' : 'Limpiar selección'}
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Resumen, pendientes en celular e historial en Drive */}
      <section
        aria-labelledby="expenses-history-heading"
        className="space-y-4 lg:col-span-7"
      >
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-[#E2E6DF] bg-white p-4">
            <p className="text-xs font-medium text-[#526056]">Hoy</p>
            <p className="font-mono-tabular mt-1 text-lg font-bold text-[#18221B] sm:text-xl">
              {formatCOP(stats.todayTotal)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E2E6DF] bg-white p-4">
            <p className="text-xs font-medium text-[#526056]">Últimos 7 días</p>
            <p className="font-mono-tabular mt-1 text-lg font-bold text-[#18221B] sm:text-xl">
              {formatCOP(stats.weekTotal)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E2E6DF] bg-white p-4">
            <p className="text-xs font-medium text-[#526056]">Total cargado</p>
            <p className="font-mono-tabular mt-1 text-lg font-bold text-[#18221B] sm:text-xl">
              {formatCOP(stats.totalAmount)}
            </p>
          </div>
        </div>

        {/* Pendientes en memoria del celular */}
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-bold text-[#18221B]">
                Gastos pendientes en el celular ({localChanges.length})
              </h3>
              <p className="mt-0.5 text-xs text-[#526056]">
                {localChanges.length === 0
                  ? 'Memoria del celular limpia · Todos los gastos subidos ya fueron liberados.'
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
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-sm font-bold text-[#18221B]">
                        {record.concept}
                      </span>
                      <span aria-hidden="true" className="text-[#849287]">
                        ·
                      </span>
                      <span className="font-mono-tabular text-sm font-bold text-[#1B4332]">
                        {formatCOP(record.amount)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#69786D]">
                      <span className="font-mono-tabular">
                        {formatDateSpanish(record.date)}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>Pendiente por subir a Drive</span>
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleStartEditLocal(record)}
                      aria-label={`Editar gasto pendiente ${record.concept}`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-[#3A473D] hover:bg-[#EEF2EB]"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLocalChange(record)}
                      aria-label={`Eliminar gasto pendiente ${record.concept}`}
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

        {/* Historial de gastos en Google Drive */}
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-3 border-b border-[#EEF2EB] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2
                id="expenses-history-heading"
                className="text-lg font-bold text-[#18221B]"
              >
                Gastos en Google Drive ({driveRecords.length})
              </h2>
              <p className="mt-0.5 text-xs text-[#526056]">
                {syncState.lastExpensesSyncAt
                  ? `Última actualización: ${formatDateTimeSpanish(
                      syncState.lastExpensesSyncAt
                    )}`
                  : 'Consulta los gastos guardados en el archivo Excel exclusivo del propietario.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onLoadDriveExpenses}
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
                      : 'Ver gastos del Drive'}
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

          {driveRecords.length > 0 && (
            <div className="mt-4">
              <label htmlFor="expenses-filter" className="sr-only">
                Filtrar gastos por concepto o fecha
              </label>
              <input
                id="expenses-filter"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar por concepto o fecha (ej. Vacunas o 2026-03)..."
                className="h-11 w-full rounded-xl border border-[#DCE2D8] bg-[#F7F8F5] px-3.5 text-sm text-[#18221B] placeholder:text-[#849287] focus:border-[#1B4332] focus:bg-white focus:outline-none"
              />
            </div>
          )}

          {!driveLoaded ? (
            <div className="py-10 text-center">
              <p className="text-base font-semibold text-[#2A362D]">
                Registro privado de gastos en Google Drive
              </p>
              <p className="mx-auto mt-1 max-w-md text-sm text-[#526056]">
                Los gastos actualizados se borran del celular. Presiona{' '}
                <strong>Ver gastos del Drive</strong> cuando quieras revisar el
                Excel completo.
              </p>
            </div>
          ) : sortedDriveRecords.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-base font-semibold text-[#2A362D]">
                {driveRecords.length === 0
                  ? 'Aún no hay gastos registrados en Drive'
                  : 'No hay gastos que coincidan con el filtro'}
              </p>
              <p className="mt-1 text-sm text-[#526056]">
                {driveRecords.length === 0
                  ? 'Selecciona el tipo de gasto, ingresa el valor y presiona Guardar y actualizar.'
                  : 'Limpia el campo de búsqueda para ver todos los gastos.'}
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
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-base font-bold text-[#18221B]">
                        {record.concept}
                      </span>
                      <span aria-hidden="true" className="text-[#849287]">
                        ·
                      </span>
                      <span className="font-mono-tabular text-base font-bold text-[#1B4332]">
                        {formatCOP(record.amount)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#69786D]">
                      <span className="font-mono-tabular">
                        {formatDateSpanish(record.date)}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>Guardado en Excel de Drive</span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteDriveRecord(record)}
                    aria-label={`Eliminar gasto ${record.concept} de Drive`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-red-700 transition-colors hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

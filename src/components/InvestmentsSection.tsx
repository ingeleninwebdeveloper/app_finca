import React, {useMemo, useState} from 'react';
import {
  CloudDownload,
  CloudUpload,
  Download,
  HardDrive,
  Landmark,
  Pencil,
  RefreshCw,
  Sprout,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import {
  type DriveSyncState,
  INVESTMENT_CATEGORIES,
  type InvestmentAdjustmentType,
  type InvestmentCategory,
  type InvestmentRecord,
  type LocalInvestmentChange,
} from '../types';
import {
  formatDateSpanish,
  formatDateTimeSpanish,
  formatMonthYearSpanish,
  getCurrentYearMonth,
  getTodayLocalISO,
} from '../lib/dates';
import {getInvestmentValuationAsOf} from '../lib/finances';

interface InvestmentsSectionProps {
  isWorkerMode: boolean;
  localChanges: LocalInvestmentChange[];
  driveInvestments: InvestmentRecord[];
  driveLoaded: boolean;
  isLoadingDrive: boolean;
  syncState: DriveSyncState;
  isOnline: boolean;
  isSyncing: boolean;
  onSaveLocal: (input: {
    localId?: string;
    date: string;
    category: InvestmentCategory;
    concept: string;
    purchaseAmount: number;
    adjustmentType: InvestmentAdjustmentType;
    monthlyAdjustment: number;
  }) => void;
  onSaveAndUpdateDrive: (input?: {
    localId?: string;
    date: string;
    category: InvestmentCategory;
    concept: string;
    purchaseAmount: number;
    adjustmentType: InvestmentAdjustmentType;
    monthlyAdjustment: number;
  }) => void;
  onDeleteLocalChange: (change: LocalInvestmentChange) => void;
  onDeleteDriveRecord: (record: InvestmentRecord) => void;
  onLoadDriveInvestments: () => void;
  onDownloadLocalExcel: () => void;
}

function formatCOP(value: number): string {
  const abs = Math.abs(Math.round(value));
  const formatted = `$${abs.toLocaleString('es-CO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
  return value < 0 ? `-${formatted}` : formatted;
}

export const InvestmentsSection: React.FC<InvestmentsSectionProps> = ({
  isWorkerMode,
  localChanges,
  driveInvestments,
  driveLoaded,
  isLoadingDrive,
  syncState,
  isOnline,
  isSyncing,
  onSaveLocal,
  onSaveAndUpdateDrive,
  onDeleteLocalChange,
  onDeleteDriveRecord,
  onLoadDriveInvestments,
  onDownloadLocalExcel,
}) => {
  const todayISO = getTodayLocalISO();
  const currentMonth = getCurrentYearMonth();

  const [editingLocalId, setEditingLocalId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] =
    useState<InvestmentCategory | null>(null);
  const [conceptInput, setConceptInput] = useState('');
  const [purchaseAmountInput, setPurchaseAmountInput] = useState('');
  const [adjustmentType, setAdjustmentType] =
    useState<InvestmentAdjustmentType>('depreciation');
  const [monthlyAdjustmentInput, setMonthlyAdjustmentInput] = useState('');
  const [dateInput, setDateInput] = useState(todayISO);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<
    'all' | InvestmentCategory
  >('all');
  const [searchQuery, setSearchQuery] = useState('');

  const localUpserts = useMemo(
    () =>
      [...localChanges]
        .filter((c) => c.action === 'upsert')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [localChanges]
  );

  const allCombinedInvestments = useMemo<InvestmentRecord[]>(() => {
    const pendingAsRecords: InvestmentRecord[] = localUpserts.map((c) => ({
      id: c.id,
      date: c.date,
      category: c.category,
      concept: c.concept,
      purchaseAmount: c.purchaseAmount,
      adjustmentType: c.adjustmentType,
      monthlyAdjustment: c.monthlyAdjustment,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }));
    return [...driveInvestments, ...pendingAsRecords];
  }, [driveInvestments, localUpserts]);

  const summary = useMemo(() => {
    let totalInvested = 0;
    let totalCurrentValue = 0;
    let monthlyAppreciationTotal = 0;
    let monthlyDepreciationTotal = 0;

    for (const inv of allCombinedInvestments) {
      totalInvested += inv.purchaseAmount;
      const snap = getInvestmentValuationAsOf(inv, currentMonth);
      totalCurrentValue += snap.currentValue;
      if (inv.date.slice(0, 7) <= currentMonth) {
        if (inv.adjustmentType === 'appreciation') {
          monthlyAppreciationTotal += inv.monthlyAdjustment;
        } else {
          monthlyDepreciationTotal += inv.monthlyAdjustment;
        }
      }
    }

    const netAccumulatedChange = totalCurrentValue - totalInvested;
    return {
      count: allCombinedInvestments.length,
      totalInvested: Math.round(totalInvested),
      totalCurrentValue: Math.round(totalCurrentValue),
      netAccumulatedChange: Math.round(netAccumulatedChange),
      monthlyAppreciationTotal: Math.round(monthlyAppreciationTotal),
      monthlyDepreciationTotal: Math.round(monthlyDepreciationTotal),
    };
  }, [allCombinedInvestments, currentMonth]);

  const filteredDriveInvestments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...driveInvestments]
      .filter((item) => {
        if (categoryFilter !== 'all' && item.category !== categoryFilter) {
          return false;
        }
        if (
          q &&
          !item.concept.toLowerCase().includes(q) &&
          !item.category.toLowerCase().includes(q) &&
          !item.date.includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const cmp = b.date.localeCompare(a.date);
        return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
      });
  }, [categoryFilter, driveInvestments, searchQuery]);

  if (isWorkerMode) {
    return null;
  }

  const resetForm = () => {
    setEditingLocalId(null);
    setSelectedCategory(null);
    setConceptInput('');
    setPurchaseAmountInput('');
    setAdjustmentType('depreciation');
    setMonthlyAdjustmentInput('');
    setDateInput(getTodayLocalISO());
    setErrorMsg(null);
  };

  const handleSelectCategory = (category: InvestmentCategory) => {
    setSelectedCategory(category);
    if (category === 'Maquinaria y equipos') {
      setAdjustmentType('depreciation');
    } else if (selectedCategory !== 'Animales') {
      setAdjustmentType('appreciation');
    }
    if (errorMsg) setErrorMsg(null);
  };

  const validateInput = () => {
    if (!selectedCategory) {
      setErrorMsg('Selecciona si la inversión es Maquinaria y equipos o Animales.');
      return null;
    }

    const cleanConcept = conceptInput.trim();
    if (!cleanConcept) {
      setErrorMsg(
        selectedCategory === 'Maquinaria y equipos'
          ? 'Escribe qué maquinaria o equipo compraste.'
          : 'Escribe qué animales compraste (ej. Terneras o Mulas).'
      );
      return null;
    }

    const normPurchase = purchaseAmountInput
      .replace(/\s+/g, '')
      .replace(',', '.')
      .trim();
    const parsedPurchase = Number(normPurchase);
    if (!normPurchase || Number.isNaN(parsedPurchase) || parsedPurchase <= 0) {
      setErrorMsg('Ingresa un valor de compra válido mayor a 0.');
      return null;
    }

    const normMonthly = monthlyAdjustmentInput
      .replace(/\s+/g, '')
      .replace(',', '.')
      .trim();
    const parsedMonthly = normMonthly === '' ? 0 : Number(normMonthly);
    if (Number.isNaN(parsedMonthly) || parsedMonthly < 0) {
      setErrorMsg(
        'Ingresa un valor mensual de apreciación o depreciación válido (0 o mayor).'
      );
      return null;
    }

    if (!dateInput || !/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
      setErrorMsg('Selecciona una fecha válida de compra.');
      return null;
    }

    const finalAdjustmentType: InvestmentAdjustmentType =
      selectedCategory === 'Maquinaria y equipos'
        ? 'depreciation'
        : adjustmentType;

    setErrorMsg(null);
    return {
      localId: editingLocalId || undefined,
      date: dateInput,
      category: selectedCategory,
      concept: cleanConcept,
      purchaseAmount: Math.round(parsedPurchase * 100) / 100,
      adjustmentType: finalAdjustmentType,
      monthlyAdjustment: Math.round(parsedMonthly * 100) / 100,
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
      conceptInput.trim().length > 0 ||
      purchaseAmountInput.trim().length > 0 ||
      monthlyAdjustmentInput.trim().length > 0;

    if (hasDraft || editingLocalId) {
      const valid = validateInput();
      if (!valid) return;
      onSaveAndUpdateDrive(valid);
      resetForm();
    } else {
      onSaveAndUpdateDrive(undefined);
    }
  };

  const handleStartEditLocal = (record: LocalInvestmentChange) => {
    setEditingLocalId(record.id);
    setSelectedCategory(record.category);
    setConceptInput(record.concept);
    setPurchaseAmountInput(String(record.purchaseAmount));
    setAdjustmentType(record.adjustmentType);
    setMonthlyAdjustmentInput(String(record.monthlyAdjustment));
    setDateInput(record.date);
    setErrorMsg(null);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* Formulario de registro de inversiones */}
      <section
        aria-labelledby="investments-form-heading"
        className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6 lg:col-span-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="investments-form-heading"
              className="text-xl font-bold tracking-tight text-[#18221B]"
            >
              {editingLocalId
                ? 'Editar inversión pendiente'
                : 'Registrar inversión'}
            </h2>
            <p className="mt-1 text-sm text-[#526056]">
              Registra compras de maquinaria, equipos o animales con su
              depreciación o apreciación mensual. Solo visible para el
              propietario.
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E9F2EC] text-[#1B4332]">
            <Landmark className="h-5 w-5" aria-hidden="true" />
          </div>
        </div>

        <form onSubmit={handleSaveOnly} className="mt-5 space-y-5">
          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold text-[#18221B]">
              Tipo de inversión
            </legend>
            <div className="grid grid-cols-2 gap-2.5">
              {INVESTMENT_CATEGORIES.map((category) => {
                const active = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => handleSelectCategory(category)}
                    aria-pressed={active}
                    className={`flex min-h-[54px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-center text-sm font-semibold transition-colors ${
                      active
                        ? 'border-[#1B4332] bg-[#1B4332] text-white'
                        : 'border-[#D4DBD0] bg-[#F7F8F5] text-[#2A362D] hover:bg-[#EEF2EB]'
                    }`}
                  >
                    {category === 'Maquinaria y equipos' ? (
                      <Wrench className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Sprout className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{category}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {selectedCategory && (
            <>
              <div>
                <label
                  htmlFor="investment-concept"
                  className="block text-sm font-semibold text-[#18221B]"
                >
                  {selectedCategory === 'Maquinaria y equipos'
                    ? 'Nombre de la maquinaria o equipo'
                    : 'Descripción de los animales comprados'}
                </label>
                <input
                  id="investment-concept"
                  type="text"
                  placeholder={
                    selectedCategory === 'Maquinaria y equipos'
                      ? 'Ej. Guadañadora Stihl, Tanque frío'
                      : 'Ej. 3 Terneras Holstein o 2 Mulas de carga'
                  }
                  value={conceptInput}
                  onChange={(e) => {
                    setConceptInput(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  className="mt-2 h-12 w-full rounded-xl border border-[#CED6CA] bg-[#FBFDF9] px-4 text-base font-medium text-[#18221B] placeholder:text-sm placeholder:font-normal placeholder:text-[#849287] focus:border-[#1B4332] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
                />
              </div>

              <div>
                <label
                  htmlFor="investment-purchase-amount"
                  className="block text-sm font-semibold text-[#18221B]"
                >
                  Valor de la compra ($)
                </label>
                <div className="relative mt-2">
                  <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-base font-bold text-[#526056]">
                    $
                  </span>
                  <input
                    id="investment-purchase-amount"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="1"
                    placeholder="Ej. 3500000"
                    value={purchaseAmountInput}
                    onChange={(e) => {
                      setPurchaseAmountInput(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    className="font-mono-tabular h-12 w-full rounded-xl border border-[#CED6CA] bg-[#FBFDF9] pl-9 pr-4 text-lg font-semibold text-[#18221B] placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:text-[#849287] focus:border-[#1B4332] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
                  />
                </div>
              </div>

              {selectedCategory === 'Animales' ? (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold text-[#18221B]">
                    Comportamiento mensual del animal
                  </legend>
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F3F5F0] p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAdjustmentType('appreciation');
                        if (errorMsg) setErrorMsg(null);
                      }}
                      aria-pressed={adjustmentType === 'appreciation'}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors sm:text-sm ${
                        adjustmentType === 'appreciation'
                          ? 'bg-white text-[#1B4332] shadow-xs'
                          : 'text-[#526056] hover:text-[#18221B]'
                      }`}
                    >
                      <TrendingUp
                        className="h-4 w-4 shrink-0 text-[#1B4332]"
                        aria-hidden="true"
                      />
                      <span>Apreciación (+)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAdjustmentType('depreciation');
                        if (errorMsg) setErrorMsg(null);
                      }}
                      aria-pressed={adjustmentType === 'depreciation'}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors sm:text-sm ${
                        adjustmentType === 'depreciation'
                          ? 'bg-white text-amber-950 shadow-xs'
                          : 'text-[#526056] hover:text-[#18221B]'
                      }`}
                    >
                      <TrendingDown
                        className="h-4 w-4 shrink-0 text-amber-700"
                        aria-hidden="true"
                      />
                      <span>Depreciación (−)</span>
                    </button>
                  </div>
                  <p className="text-xs text-[#526056]">
                    {adjustmentType === 'appreciation'
                      ? 'Usa apreciación para terneras o novillas que ganan valor cada mes.'
                      : 'Usa depreciación para mulas u otros animales adultos que pierden valor con el tiempo.'}
                  </p>
                </fieldset>
              ) : (
                <p className="rounded-xl border border-[#E2E6DF] bg-[#F7F8F5] px-3.5 py-2.5 text-xs font-medium text-[#3A473D]">
                  La maquinaria y equipos aplican{' '}
                  <strong>depreciación mensual</strong> automáticamente por uso y
                  desgaste.
                </p>
              )}

              <div>
                <label
                  htmlFor="investment-monthly-adjustment"
                  className="block text-sm font-semibold text-[#18221B]"
                >
                  {selectedCategory === 'Animales' &&
                  adjustmentType === 'appreciation'
                    ? 'Valor de apreciación mensual ($)'
                    : 'Valor de depreciación mensual ($)'}
                </label>
                <div className="relative mt-2">
                  <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-base font-bold text-[#526056]">
                    $
                  </span>
                  <input
                    id="investment-monthly-adjustment"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    placeholder={
                      selectedCategory === 'Animales' &&
                      adjustmentType === 'appreciation'
                        ? 'Ej. 150000'
                        : 'Ej. 60000'
                    }
                    value={monthlyAdjustmentInput}
                    onChange={(e) => {
                      setMonthlyAdjustmentInput(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    className="font-mono-tabular h-12 w-full rounded-xl border border-[#CED6CA] bg-[#FBFDF9] pl-9 pr-4 text-lg font-semibold text-[#18221B] placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:text-[#849287] focus:border-[#1B4332] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="investment-date"
                  className="block text-sm font-semibold text-[#18221B]"
                >
                  Fecha de compra
                </label>
                <input
                  id="investment-date"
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

            {(editingLocalId || selectedCategory) && (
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

      {/* Resumen de inversiones, pendientes y Drive */}
      <section
        aria-labelledby="investments-history-heading"
        className="space-y-4 lg:col-span-7"
      >
        {/* Resumen patrimonial */}
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-1">
            <h3 className="text-base font-bold text-[#18221B]">
              Resumen de inversiones ({summary.count})
            </h3>
            <p className="text-xs text-[#526056]">
              Valor acumulado al mes actual ({formatMonthYearSpanish(currentMonth)})
              considerando compras, apreciaciones y depreciaciones mensuales.
            </p>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[#DCE2D8] bg-[#F7F8F5] p-3.5">
              <p className="text-xs font-semibold text-[#526056]">
                Total invertido en compras
              </p>
              <p className="font-mono-tabular mt-1 text-lg font-bold text-[#18221B] sm:text-xl">
                {formatCOP(summary.totalInvested)}
              </p>
              <p className="mt-0.5 text-[11px] text-[#69786D]">
                Capital inicial registrado
              </p>
            </div>

            <div className="rounded-xl border border-[#DCE2D8] bg-[#F7F8F5] p-3.5">
              <p className="text-xs font-semibold text-[#526056]">
                Variación mensual activa
              </p>
              <p className="font-mono-tabular mt-1 text-lg font-bold text-[#18221B] sm:text-xl">
                {formatCOP(
                  summary.monthlyAppreciationTotal -
                    summary.monthlyDepreciationTotal
                )}
                <span className="text-xs font-medium text-[#526056]">/mes</span>
              </p>
              <p className="mt-0.5 text-[11px] text-[#526056]">
                <span className="text-[#1B4332]">
                  +{formatCOP(summary.monthlyAppreciationTotal)}
                </span>
                {' · '}
                <span className="text-amber-900">
                  −{formatCOP(summary.monthlyDepreciationTotal)}
                </span>
              </p>
            </div>

            <div
              className={`rounded-xl border p-3.5 ${
                summary.netAccumulatedChange >= 0
                  ? 'border-[#B7D7C2] bg-[#E9F2EC]'
                  : 'border-[#F0D9CE] bg-[#FDF7F4]'
              }`}
            >
              <p
                className={`text-xs font-semibold ${
                  summary.netAccumulatedChange >= 0
                    ? 'text-[#1B4332]'
                    : 'text-amber-900'
                }`}
              >
                Valor estimado actual
              </p>
              <p className="font-mono-tabular mt-1 text-lg font-bold text-[#18221B] sm:text-xl">
                {formatCOP(summary.totalCurrentValue)}
              </p>
              <p
                className={`mt-0.5 text-[11px] font-semibold ${
                  summary.netAccumulatedChange >= 0
                    ? 'text-[#1B4332]'
                    : 'text-amber-900'
                }`}
              >
                {summary.netAccumulatedChange >= 0 ? 'Apreciación' : 'Depreciación'}{' '}
                acumulada: {summary.netAccumulatedChange >= 0 ? '+' : ''}
                {formatCOP(summary.netAccumulatedChange)}
              </p>
            </div>
          </div>
        </div>

        {/* Inversiones pendientes en el celular */}
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-bold text-[#18221B]">
                Inversiones pendientes en el celular ({localUpserts.length})
              </h3>
              <p className="mt-0.5 text-xs text-[#526056]">
                {localUpserts.length === 0
                  ? 'Memoria del celular limpia · Todas las inversiones subidas ya están en Google Drive.'
                  : 'Presiona Guardar y actualizar para respaldarlas en Drive y limpiar el celular.'}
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
                      <span className="font-mono-tabular text-sm font-bold text-[#18221B]">
                        {formatCOP(record.purchaseAmount)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#69786D]">
                      <span>{record.category}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono-tabular">
                        {formatDateSpanish(record.date)}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span
                        className={`font-mono-tabular font-semibold ${
                          record.adjustmentType === 'appreciation'
                            ? 'text-[#1B4332]'
                            : 'text-amber-900'
                        }`}
                      >
                        {record.adjustmentType === 'appreciation'
                          ? `Apreciación +${formatCOP(record.monthlyAdjustment)}/mes`
                          : `Depreciación −${formatCOP(record.monthlyAdjustment)}/mes`}
                      </span>
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleStartEditLocal(record)}
                      aria-label={`Editar inversión pendiente ${record.concept}`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-[#3A473D] hover:bg-[#EEF2EB]"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLocalChange(record)}
                      aria-label={`Eliminar inversión pendiente ${record.concept}`}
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

        {/* Historial de inversiones en Google Drive */}
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-3 border-b border-[#EEF2EB] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2
                id="investments-history-heading"
                className="text-lg font-bold text-[#18221B]"
              >
                Inversiones guardadas en Google Drive
              </h2>
              <p className="mt-0.5 text-xs text-[#526056]">
                {syncState.lastInvestmentsSyncAt
                  ? `Última actualización: ${formatDateTimeSpanish(
                      syncState.lastInvestmentsSyncAt
                    )}`
                  : 'Consulta tus compras de maquinaria, equipos y animales desde Google Drive.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onLoadDriveInvestments}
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
                      : 'Ver datos del Drive'}
                </span>
              </button>

              {(driveInvestments.length > 0 || localUpserts.length > 0) && (
                <button
                  type="button"
                  onClick={onDownloadLocalExcel}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4DBD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B4332] hover:bg-[#F7F8F5] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Excel Inversiones</span>
                </button>
              )}
            </div>
          </div>

          {driveInvestments.length > 0 && (
            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="flex-1">
                <label htmlFor="investments-filter" className="sr-only">
                  Filtrar inversiones por detalle o fecha
                </label>
                <input
                  id="investments-filter"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrar por maquinaria, animal o fecha..."
                  className="h-11 w-full rounded-xl border border-[#DCE2D8] bg-[#F7F8F5] px-3.5 text-sm text-[#18221B] placeholder:text-[#849287] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                />
              </div>

              <div
                role="group"
                aria-label="Filtrar por tipo de inversión"
                className="grid grid-cols-3 gap-1 rounded-xl bg-[#F3F5F0] p-1 text-xs font-semibold"
              >
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`rounded-lg px-2.5 py-2 whitespace-nowrap ${
                    categoryFilter === 'all'
                      ? 'bg-white text-[#18221B] shadow-xs'
                      : 'text-[#526056]'
                  }`}
                >
                  Todas
                </button>
                <button
                  type="button"
                  onClick={() => setCategoryFilter('Maquinaria y equipos')}
                  className={`rounded-lg px-2.5 py-2 whitespace-nowrap ${
                    categoryFilter === 'Maquinaria y equipos'
                      ? 'bg-white text-[#18221B] shadow-xs'
                      : 'text-[#526056]'
                  }`}
                >
                  Maquinaria
                </button>
                <button
                  type="button"
                  onClick={() => setCategoryFilter('Animales')}
                  className={`rounded-lg px-2.5 py-2 whitespace-nowrap ${
                    categoryFilter === 'Animales'
                      ? 'bg-white text-[#1B4332] shadow-xs'
                      : 'text-[#526056]'
                  }`}
                >
                  Animales
                </button>
              </div>
            </div>
          )}

          {!driveLoaded ? (
            <div className="py-10 text-center">
              <p className="text-base font-semibold text-[#2A362D]">
                Registro privado de inversiones en Google Drive
              </p>
              <p className="mx-auto mt-1 max-w-md text-sm text-[#526056]">
                Presiona <strong>Ver datos del Drive</strong> para consultar tus
                compras de maquinaria, equipos y animales con su valor actual.
              </p>
            </div>
          ) : filteredDriveInvestments.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-base font-semibold text-[#2A362D]">
                {driveInvestments.length === 0
                  ? 'Aún no hay inversiones guardadas en Drive'
                  : 'No hay inversiones que coincidan con ese filtro'}
              </p>
              <p className="mt-1 text-sm text-[#526056]">
                {driveInvestments.length === 0
                  ? 'Registra una compra de maquinaria, equipos o animales y presiona Guardar y actualizar.'
                  : 'Prueba limpiando la búsqueda o seleccionando Todas.'}
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#EEF2EB] border-t border-[#EEF2EB]">
              {filteredDriveInvestments.map((record) => {
                const snap = getInvestmentValuationAsOf(record, currentMonth);
                return (
                  <div
                    key={record.id}
                    className="flex items-center justify-between gap-3 py-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-sm font-bold text-[#18221B]">
                          {record.concept}
                        </span>
                        <span aria-hidden="true" className="text-[#849287]">
                          ·
                        </span>
                        <span className="font-mono-tabular text-sm font-bold text-[#18221B]">
                          Compra: {formatCOP(record.purchaseAmount)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#526056]">
                        <span>{record.category}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono-tabular">
                          {formatDateSpanish(record.date)}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span
                          className={`font-mono-tabular font-semibold ${
                            record.adjustmentType === 'appreciation'
                              ? 'text-[#1B4332]'
                              : 'text-amber-900'
                          }`}
                        >
                          {record.adjustmentType === 'appreciation'
                            ? `+${formatCOP(record.monthlyAdjustment)}/mes`
                            : `−${formatCOP(record.monthlyAdjustment)}/mes`}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono-tabular font-semibold text-[#18221B]">
                          Valor actual: {formatCOP(snap.currentValue)}
                        </span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteDriveRecord(record)}
                      aria-label={`Eliminar inversión ${record.concept} de Drive`}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-red-700 transition-colors hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

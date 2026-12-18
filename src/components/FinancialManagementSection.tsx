import React, {useMemo, useState} from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Calendar,
  CloudDownload,
  Landmark,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import type {
  ExpenseRecord,
  IncomeRecord,
  InvestmentRecord,
  MilkRecord,
} from '../types';
import {formatMonthYearSpanish} from '../lib/dates';
import {
  buildMonthlyFinancialSummaries,
  type MonthlyFinancialSummary,
} from '../lib/finances';
import {loadSavedMilkPrice} from '../lib/storage';

interface FinancialManagementSectionProps {
  isWorkerMode: boolean;
  milkRecords: MilkRecord[];
  expenses: ExpenseRecord[];
  incomes: IncomeRecord[];
  investments: InvestmentRecord[];
  isOnline: boolean;
  isLoadingData: boolean;
  anyDriveLoaded: boolean;
  onRefreshFromDrive: () => void;
  onNavigateTab: (tab: 'gastos' | 'inversiones') => void;
}

function formatCOP(value: number): string {
  const abs = Math.abs(Math.round(value));
  const formatted = `$${abs.toLocaleString('es-CO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
  return value < 0 ? `-${formatted}` : formatted;
}

function formatSignedCOP(value: number): string {
  const rounded = Math.round(value);
  if (rounded > 0) return `+${formatCOP(rounded)}`;
  return formatCOP(rounded);
}

export const FinancialManagementSection: React.FC<
  FinancialManagementSectionProps
> = ({
  isWorkerMode,
  milkRecords,
  expenses,
  incomes,
  investments,
  isOnline,
  isLoadingData,
  anyDriveLoaded,
  onRefreshFromDrive,
  onNavigateTab,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const milkPricePerLiter = loadSavedMilkPrice();

  const monthlySummaries = useMemo(
    () =>
      buildMonthlyFinancialSummaries({
        milkRecords,
        milkPricePerLiter,
        expenses,
        incomes,
        investments,
      }),
    [expenses, incomes, investments, milkPricePerLiter, milkRecords]
  );

  const activeSummary: MonthlyFinancialSummary = useMemo(() => {
    if (selectedMonth === 'all') {
      const latestAssetValue =
        monthlySummaries.length > 0
          ? monthlySummaries[0].accumulatedAssetValue
          : 0;
      return monthlySummaries.reduce<MonthlyFinancialSummary>(
        (acc, m) => ({
          month: 'all',
          milkLiters: acc.milkLiters + m.milkLiters,
          milkIncome: acc.milkIncome + m.milkIncome,
          otherIncome: acc.otherIncome + m.otherIncome,
          otherIncomeCount: acc.otherIncomeCount + m.otherIncomeCount,
          totalIncome: acc.totalIncome + m.totalIncome,
          expenseTotal: acc.expenseTotal + m.expenseTotal,
          expenseCount: acc.expenseCount + m.expenseCount,
          operatingUtility: acc.operatingUtility + m.operatingUtility,
          investmentPurchases:
            acc.investmentPurchases + m.investmentPurchases,
          investmentPurchasesCount:
            acc.investmentPurchasesCount + m.investmentPurchasesCount,
          investmentAppreciation:
            acc.investmentAppreciation + m.investmentAppreciation,
          investmentDepreciation:
            acc.investmentDepreciation + m.investmentDepreciation,
          investmentNetValuation:
            acc.investmentNetValuation + m.investmentNetValuation,
          investmentUtility: acc.investmentUtility + m.investmentUtility,
          totalUtility: acc.totalUtility + m.totalUtility,
          accumulatedAssetValue: latestAssetValue,
        }),
        {
          month: 'all',
          milkLiters: 0,
          milkIncome: 0,
          otherIncome: 0,
          otherIncomeCount: 0,
          totalIncome: 0,
          expenseTotal: 0,
          expenseCount: 0,
          operatingUtility: 0,
          investmentPurchases: 0,
          investmentPurchasesCount: 0,
          investmentAppreciation: 0,
          investmentDepreciation: 0,
          investmentNetValuation: 0,
          investmentUtility: 0,
          totalUtility: 0,
          accumulatedAssetValue: latestAssetValue,
        }
      );
    }

    return (
      monthlySummaries.find((m) => m.month === selectedMonth) || {
        month: selectedMonth,
        milkLiters: 0,
        milkIncome: 0,
        otherIncome: 0,
        otherIncomeCount: 0,
        totalIncome: 0,
        expenseTotal: 0,
        expenseCount: 0,
        operatingUtility: 0,
        investmentPurchases: 0,
        investmentPurchasesCount: 0,
        investmentAppreciation: 0,
        investmentDepreciation: 0,
        investmentNetValuation: 0,
        investmentUtility: 0,
        totalUtility: 0,
        accumulatedAssetValue: 0,
      }
    );
  }, [monthlySummaries, selectedMonth]);

  if (isWorkerMode) {
    return null;
  }

  const activePeriodLabel =
    selectedMonth === 'all'
      ? 'Todos los meses'
      : formatMonthYearSpanish(selectedMonth);

  return (
    <div className="space-y-6">
      {/* Encabezado y selector de mes */}
      <section className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[#18221B]">
              Gestión financiera
            </h2>
            <p className="mt-1 text-sm text-[#526056]">
              Solo visible para el propietario · Relaciona los ingresos y gastos
              de la finca, el impacto mensual de las inversiones y la utilidad
              total.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <label htmlFor="financial-month-select" className="sr-only">
                Seleccionar mes
              </label>
              <Calendar
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526056]"
                aria-hidden="true"
              />
              <select
                id="financial-month-select"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="h-11 rounded-xl border border-[#CED6CA] bg-[#F7F8F5] pl-9 pr-8 text-xs font-semibold text-[#18221B] focus:border-[#1B4332] focus:bg-white focus:outline-none sm:text-sm"
              >
                <option value="all">Todos los meses</option>
                {monthlySummaries.map((m) => (
                  <option key={m.month} value={m.month}>
                    {formatMonthYearSpanish(m.month)}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={onRefreshFromDrive}
              disabled={!isOnline || isLoadingData}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#1B4332] px-4 text-xs font-semibold text-white hover:bg-[#143325] disabled:opacity-50 whitespace-nowrap sm:text-sm"
            >
              {isLoadingData ? (
                <RefreshCw
                  className="h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <CloudDownload className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {isLoadingData
                  ? 'Cargando...'
                  : anyDriveLoaded
                    ? 'Actualizar datos'
                    : 'Cargar datos de Drive'}
              </span>
            </button>
          </div>
        </div>

        {/* Campo 3: Utilidad Total (relaciona utilidad ingresos/gastos con utilidad inversiones) */}
        <div
          className={`mt-5 rounded-2xl border p-5 sm:p-6 ${
            activeSummary.totalUtility >= 0
              ? 'border-[#B7D7C2] bg-[#E9F2EC]'
              : 'border-red-200 bg-red-50'
          }`}
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <TrendingUp
                  className={`h-4 w-4 ${
                    activeSummary.totalUtility >= 0
                      ? 'text-[#1B4332]'
                      : 'text-red-700'
                  }`}
                  aria-hidden="true"
                />
                <p
                  className={`text-xs font-bold uppercase tracking-wider ${
                    activeSummary.totalUtility >= 0
                      ? 'text-[#1B4332]'
                      : 'text-red-800'
                  }`}
                >
                  Utilidad total de la finca · {activePeriodLabel}
                </p>
              </div>
              <p
                className={`font-mono-tabular mt-2 text-3xl font-bold tracking-tight sm:text-4xl ${
                  activeSummary.totalUtility >= 0
                    ? 'text-[#18221B]'
                    : 'text-red-700'
                }`}
              >
                {formatCOP(activeSummary.totalUtility)}
              </p>
              <p className="mt-1 text-xs font-medium text-[#3A473D]">
                {activeSummary.totalUtility >= 0
                  ? 'Balance general positivo combinando operación e inversiones'
                  : 'Balance general negativo en el período seleccionado'}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-black/10 pt-3 text-xs sm:grid-cols-2 lg:border-t-0 lg:pt-0 lg:text-right">
              <div>
                <p className="text-[#526056]">Utilidad ingresos − gastos</p>
                <p
                  className={`font-mono-tabular mt-0.5 text-base font-bold ${
                    activeSummary.operatingUtility >= 0
                      ? 'text-[#1B4332]'
                      : 'text-red-700'
                  }`}
                >
                  {formatSignedCOP(activeSummary.operatingUtility)}
                </p>
              </div>
              <div>
                <p className="text-[#526056]">Utilidad inversiones</p>
                <p
                  className={`font-mono-tabular mt-0.5 text-base font-bold ${
                    activeSummary.investmentUtility >= 0
                      ? 'text-[#1B4332]'
                      : 'text-amber-950'
                  }`}
                >
                  {formatSignedCOP(activeSummary.investmentUtility)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Campos 1 y 2: Relación Ingresos/Gastos y Relación Inversiones (Compra, Apreciación y Depreciación) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Campo 1: Utilidad de la finca (Ingresos y Gastos) */}
        <section className="flex flex-col justify-between rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#18221B]">
                  Utilidad por ingresos y gastos
                </h3>
                <p className="mt-0.5 text-xs text-[#526056]">
                  Relación entre ventas de leche, otros ingresos y gastos de{' '}
                  {activePeriodLabel}.
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E9F2EC] text-[#1B4332]">
                <ArrowUpCircle className="h-5 w-5" aria-hidden="true" />
              </div>
            </div>

            <div className="mt-5 divide-y divide-[#EEF2EB] border-t border-[#EEF2EB]">
              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-semibold text-[#18221B]">
                    Venta de leche ({formatCOP(milkPricePerLiter)}/L)
                  </p>
                  <p className="font-mono-tabular text-xs text-[#526056]">
                    {activeSummary.milkLiters.toLocaleString('es-CO', {
                      maximumFractionDigits: 1,
                    })}{' '}
                    litros registrados
                  </p>
                </div>
                <span className="font-mono-tabular text-sm font-bold text-[#1B4332]">
                  +{formatCOP(activeSummary.milkIncome)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-semibold text-[#18221B]">
                    Otros ingresos registrados
                  </p>
                  <p className="text-xs text-[#526056]">
                    {activeSummary.otherIncomeCount}{' '}
                    {activeSummary.otherIncomeCount === 1
                      ? 'movimiento'
                      : 'movimientos'}
                  </p>
                </div>
                <span className="font-mono-tabular text-sm font-bold text-[#1B4332]">
                  +{formatCOP(activeSummary.otherIncome)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-semibold text-[#18221B]">
                    Gastos generados
                  </p>
                  <p className="text-xs text-[#526056]">
                    {activeSummary.expenseCount}{' '}
                    {activeSummary.expenseCount === 1
                      ? 'registro'
                      : 'registros'}
                  </p>
                </div>
                <span className="font-mono-tabular text-sm font-bold text-amber-950">
                  −{formatCOP(activeSummary.expenseTotal)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 pt-4">
                <div>
                  <p className="text-sm font-bold text-[#18221B]">
                    Utilidad (Ingresos − Gastos)
                  </p>
                  <p className="text-xs text-[#526056]">
                    Total ingresos: {formatCOP(activeSummary.totalIncome)}
                  </p>
                </div>
                <span
                  className={`font-mono-tabular text-xl font-bold ${
                    activeSummary.operatingUtility >= 0
                      ? 'text-[#1B4332]'
                      : 'text-red-700'
                  }`}
                >
                  {formatCOP(activeSummary.operatingUtility)}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 border-t border-[#EEF2EB] pt-4">
            <button
              type="button"
              onClick={() => onNavigateTab('gastos')}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] px-4 text-xs font-semibold text-[#1B4332] hover:bg-[#EEF2EB]"
            >
              <ArrowDownCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Ir a registrar gastos o ingresos</span>
            </button>
          </div>
        </section>

        {/* Campo 2: Utilidad con respecto a Inversiones (Compra, Apreciación y Depreciación mensual) */}
        <section className="flex flex-col justify-between rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#18221B]">
                  Utilidad por inversiones
                </h3>
                <p className="mt-0.5 text-xs text-[#526056]">
                  Compras de maquinaria y animales junto con su apreciación y
                  depreciación mensual en {activePeriodLabel}.
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E9F2EC] text-[#1B4332]">
                <Landmark className="h-5 w-5" aria-hidden="true" />
              </div>
            </div>

            <div className="mt-5 divide-y divide-[#EEF2EB] border-t border-[#EEF2EB]">
              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-semibold text-[#18221B]">
                    Compras de inversiones
                  </p>
                  <p className="text-xs text-[#526056]">
                    {activeSummary.investmentPurchasesCount}{' '}
                    {activeSummary.investmentPurchasesCount === 1
                      ? 'compra realizada'
                      : 'compras realizadas'}
                  </p>
                </div>
                <span className="font-mono-tabular text-sm font-bold text-[#1B4332]">
                  +{formatCOP(activeSummary.investmentPurchases)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-semibold text-[#18221B]">
                    Apreciación mensual (animales en crecimiento)
                  </p>
                  <p className="text-xs text-[#526056]">
                    Valor ganado por mes en terneras o ganado joven
                  </p>
                </div>
                <span className="font-mono-tabular text-sm font-bold text-[#1B4332]">
                  +{formatCOP(activeSummary.investmentAppreciation)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-semibold text-[#18221B]">
                    Depreciación mensual (maquinaria y animales adultos)
                  </p>
                  <p className="text-xs text-[#526056]">
                    Desgaste mensual acumulado de equipos y mulas
                  </p>
                </div>
                <span className="font-mono-tabular text-sm font-bold text-amber-950">
                  −{formatCOP(activeSummary.investmentDepreciation)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 pt-4">
                <div>
                  <p className="text-sm font-bold text-[#18221B]">
                    Utilidad de inversiones
                  </p>
                  <p className="text-xs text-[#526056]">
                    Compra + apreciación − depreciación · Valor actual:{' '}
                    <span className="font-mono-tabular font-semibold text-[#18221B]">
                      {formatCOP(activeSummary.accumulatedAssetValue)}
                    </span>
                  </p>
                </div>
                <span
                  className={`font-mono-tabular text-xl font-bold ${
                    activeSummary.investmentUtility >= 0
                      ? 'text-[#1B4332]'
                      : 'text-red-700'
                  }`}
                >
                  {formatCOP(activeSummary.investmentUtility)}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 border-t border-[#EEF2EB] pt-4">
            <button
              type="button"
              onClick={() => onNavigateTab('inversiones')}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] px-4 text-xs font-semibold text-[#1B4332] hover:bg-[#EEF2EB]"
            >
              <Landmark className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Ir a registrar inversiones</span>
            </button>
          </div>
        </section>
      </div>

      {/* Tabla mensual completa: Ingresos/Gastos + Inversiones + Utilidad Total mes por mes */}
      <section className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-[#18221B]">
              Balance financiero mes por mes
            </h3>
            <p className="mt-0.5 text-xs text-[#526056]">
              Haz clic en cualquier mes para ver el detalle arriba. Cada fila
              relaciona ingresos, gastos, inversiones y su utilidad total.
            </p>
          </div>
          {selectedMonth !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedMonth('all')}
              className="text-xs font-semibold text-[#1B4332] hover:underline whitespace-nowrap"
            >
              Ver todos los meses
            </button>
          )}
        </div>

        <div className="mt-4 divide-y divide-[#EEF2EB] rounded-xl border border-[#E2E6DF]">
          {monthlySummaries.map((item) => {
            const isSelected = selectedMonth === item.month;
            return (
              <button
                key={item.month}
                type="button"
                onClick={() =>
                  setSelectedMonth((prev) =>
                    prev === item.month ? 'all' : item.month
                  )
                }
                className={`flex w-full flex-col gap-3 px-4 py-3.5 text-left transition-colors lg:flex-row lg:items-center lg:justify-between ${
                  isSelected
                    ? 'bg-[#E9F2EC]'
                    : 'bg-white hover:bg-[#F7F8F5]'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#18221B]">
                    {formatMonthYearSpanish(item.month)}
                  </p>
                  <p className="mt-0.5 text-xs text-[#526056]">
                    <span className="font-mono-tabular">
                      Ingresos {formatCOP(item.totalIncome)}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono-tabular">
                      Gastos {formatCOP(item.expenseTotal)}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono-tabular">
                      Compras inv. +{formatCOP(item.investmentPurchases)}
                    </span>
                    {(item.investmentAppreciation > 0 ||
                      item.investmentDepreciation > 0) && (
                      <span>
                        {' · '}Aprec. +{formatCOP(item.investmentAppreciation)}
                        {' / '}Deprec. −{formatCOP(item.investmentDepreciation)}
                      </span>
                    )}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-3 sm:gap-5 lg:shrink-0 lg:text-right">
                  <div>
                    <p className="text-[11px] font-medium text-[#526056]">
                      Ing. − Gastos
                    </p>
                    <p
                      className={`font-mono-tabular text-sm font-bold ${
                        item.operatingUtility >= 0
                          ? 'text-[#1B4332]'
                          : 'text-red-700'
                      }`}
                    >
                      {formatCOP(item.operatingUtility)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[#526056]">
                      Inversiones
                    </p>
                    <p
                      className={`font-mono-tabular text-sm font-bold ${
                        item.investmentUtility >= 0
                          ? 'text-[#1B4332]'
                          : 'text-amber-950'
                      }`}
                    >
                      {formatCOP(item.investmentUtility)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[#18221B]">
                      Utilidad total
                    </p>
                    <p
                      className={`font-mono-tabular text-sm font-bold ${
                        item.totalUtility >= 0
                          ? 'text-[#1B4332]'
                          : 'text-red-700'
                      }`}
                    >
                      {formatCOP(item.totalUtility)}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

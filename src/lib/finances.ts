import type {
  ExpenseRecord,
  IncomeRecord,
  InvestmentRecord,
  MilkRecord,
} from '../types';
import {enumerateYearMonths, getCurrentYearMonth} from './dates';

export interface MonthlyFinancialSummary {
  month: string;
  milkLiters: number;
  milkIncome: number;
  otherIncome: number;
  otherIncomeCount: number;
  totalIncome: number;
  expenseTotal: number;
  expenseCount: number;
  operatingUtility: number; // Total ingresos - gastos
  investmentPurchases: number;
  investmentPurchasesCount: number;
  investmentAppreciation: number;
  investmentDepreciation: number;
  investmentNetValuation: number; // Apreciación - depreciación
  investmentUtility: number; // Compra de inversiones + apreciación - depreciación
  totalUtility: number; // Utilidad (ingresos - gastos) + utilidad inversiones
  accumulatedAssetValue: number; // Valor contable acumulado de las inversiones al cierre del mes
}

export interface InvestmentValuationSnapshot {
  monthsActive: number;
  accumulatedChange: number; // + para apreciación acumulada, - para depreciación acumulada
  currentValue: number;
}

export function getInvestmentValuationAsOf(
  investment: InvestmentRecord,
  asOfMonth: string = getCurrentYearMonth()
): InvestmentValuationSnapshot {
  const purchaseMonth = investment.date.slice(0, 7);
  if (
    !/^\d{4}-\d{2}$/.test(purchaseMonth) ||
    !/^\d{4}-\d{2}$/.test(asOfMonth) ||
    asOfMonth < purchaseMonth
  ) {
    return {
      monthsActive: 0,
      accumulatedChange: 0,
      currentValue: investment.purchaseAmount,
    };
  }

  const monthsActive = enumerateYearMonths(purchaseMonth, asOfMonth).length;
  if (investment.adjustmentType === 'appreciation') {
    const gain = Math.round(monthsActive * investment.monthlyAdjustment * 100) / 100;
    return {
      monthsActive,
      accumulatedChange: gain,
      currentValue: Math.round((investment.purchaseAmount + gain) * 100) / 100,
    };
  }

  const rawLoss = monthsActive * investment.monthlyAdjustment;
  const cappedLoss = Math.min(investment.purchaseAmount, rawLoss);
  const roundedLoss = Math.round(cappedLoss * 100) / 100;
  return {
    monthsActive,
    accumulatedChange: -roundedLoss,
    currentValue:
      Math.round(Math.max(0, investment.purchaseAmount - roundedLoss) * 100) /
      100,
  };
}

export function buildMonthlyFinancialSummaries(params: {
  milkRecords: MilkRecord[];
  milkPricePerLiter: number;
  expenses: ExpenseRecord[];
  incomes: IncomeRecord[];
  investments: InvestmentRecord[];
}): MonthlyFinancialSummary[] {
  const {milkRecords, milkPricePerLiter, expenses, incomes, investments} =
    params;
  const currentMonth = getCurrentYearMonth();

  const allMonths: string[] = [currentMonth];
  const collectMonth = (dateStr: string) => {
    const ym = dateStr.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) {
      allMonths.push(ym);
    }
  };

  milkRecords.forEach((r) => collectMonth(r.date));
  expenses.forEach((r) => collectMonth(r.date));
  incomes.forEach((r) => collectMonth(r.date));
  investments.forEach((r) => collectMonth(r.date));

  allMonths.sort((a, b) => a.localeCompare(b));
  const startMonth = allMonths[0];
  const endMonth = allMonths[allMonths.length - 1];
  const chronologicalMonths = enumerateYearMonths(startMonth, endMonth);

  const milkByMonth = new Map<string, number>();
  for (const m of milkRecords) {
    const ym = m.date.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) {
      milkByMonth.set(ym, (milkByMonth.get(ym) || 0) + m.liters);
    }
  }

  const expensesByMonth = new Map<string, {total: number; count: number}>();
  for (const e of expenses) {
    const ym = e.date.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) {
      const prev = expensesByMonth.get(ym) || {total: 0, count: 0};
      expensesByMonth.set(ym, {
        total: prev.total + e.amount,
        count: prev.count + 1,
      });
    }
  }

  const incomesByMonth = new Map<string, {total: number; count: number}>();
  for (const inc of incomes) {
    const ym = inc.date.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) {
      const prev = incomesByMonth.get(ym) || {total: 0, count: 0};
      incomesByMonth.set(ym, {
        total: prev.total + inc.amount,
        count: prev.count + 1,
      });
    }
  }

  const accumulatedDepByInvestment = new Map<string, number>();
  let runningAssetValue = 0;

  const summaries: MonthlyFinancialSummary[] = chronologicalMonths.map((month) => {
    const milkLiters = milkByMonth.get(month) || 0;
    const milkIncome = Math.round(milkLiters * milkPricePerLiter);
    const incInfo = incomesByMonth.get(month) || {total: 0, count: 0};
    const expInfo = expensesByMonth.get(month) || {total: 0, count: 0};
    const totalIncome = milkIncome + incInfo.total;
    const operatingUtility = totalIncome - expInfo.total;

    let investmentPurchases = 0;
    let investmentPurchasesCount = 0;
    let investmentAppreciation = 0;
    let investmentDepreciation = 0;

    for (const inv of investments) {
      const purchaseMonth = inv.date.slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(purchaseMonth) || month < purchaseMonth) {
        continue;
      }
      if (month === purchaseMonth) {
        investmentPurchases += inv.purchaseAmount;
        investmentPurchasesCount += 1;
        runningAssetValue += inv.purchaseAmount;
      }
      if (inv.adjustmentType === 'appreciation') {
        investmentAppreciation += inv.monthlyAdjustment;
        runningAssetValue += inv.monthlyAdjustment;
      } else {
        const prevDep = accumulatedDepByInvestment.get(inv.id) || 0;
        const remaining = Math.max(0, inv.purchaseAmount - prevDep);
        const depThisMonth = Math.min(inv.monthlyAdjustment, remaining);
        accumulatedDepByInvestment.set(inv.id, prevDep + depThisMonth);
        investmentDepreciation += depThisMonth;
        runningAssetValue = Math.max(0, runningAssetValue - depThisMonth);
      }
    }

    const roundedApp = Math.round(investmentAppreciation);
    const roundedDep = Math.round(investmentDepreciation);
    const roundedPurchases = Math.round(investmentPurchases);
    const investmentNetValuation = roundedApp - roundedDep;
    const investmentUtility = roundedPurchases + roundedApp - roundedDep;
    const totalUtility = operatingUtility + investmentUtility;

    return {
      month,
      milkLiters,
      milkIncome,
      otherIncome: Math.round(incInfo.total),
      otherIncomeCount: incInfo.count,
      totalIncome: Math.round(totalIncome),
      expenseTotal: Math.round(expInfo.total),
      expenseCount: expInfo.count,
      operatingUtility: Math.round(operatingUtility),
      investmentPurchases: roundedPurchases,
      investmentPurchasesCount,
      investmentAppreciation: roundedApp,
      investmentDepreciation: roundedDep,
      investmentNetValuation,
      investmentUtility,
      totalUtility: Math.round(totalUtility),
      accumulatedAssetValue: Math.round(runningAssetValue),
    };
  });

  // Devolver del mes más reciente al más antiguo
  return summaries.sort((a, b) => b.month.localeCompare(a.month));
}

import * as XLSX from 'xlsx';
import {
  type CalfRecord,
  type CowRecord,
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type ExpenseRecord,
  INCOME_CATEGORIES,
  type IncomeCategory,
  type IncomeRecord,
  type InvestmentAdjustmentType,
  type InvestmentCategory,
  type InvestmentRecord,
  type MilkRecord,
} from '../types';
import {createRecordId} from './storage';

const EXCEL_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function normalizeExcelDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(
        parsed.d
      ).padStart(2, '0')}`;
    }
  }
  const str = String(value ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }
  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(str);
  if (slashMatch) {
    const [, d, m, y] = slashMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return '';
}

export function buildMilkWorkbookBlob(records: MilkRecord[]): Blob {
  const sorted = [...records].sort((a, b) => {
    const dateCompare = a.date.localeCompare(b.date);
    if (dateCompare !== 0) return dateCompare;
    return a.createdAt.localeCompare(b.createdAt);
  });

  const rows: Array<Array<string | number>> = [
    ['Fecha', 'Litros de Leche'],
    ...sorted.map((item) => [item.date, Number(item.liters.toFixed(2))]),
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet['!cols'] = [{wch: 16}, {wch: 18}];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Leche Diaria');

  const arrayBuffer = XLSX.write(workbook, {
    bookType: 'xlsx',
    type: 'array',
  }) as ArrayBuffer;

  return new Blob([arrayBuffer], {type: EXCEL_MIME});
}

export function buildCowsWorkbookBlob(cows: CowRecord[]): Blob {
  const sorted = [...cows].sort((a, b) =>
    a.name.localeCompare(b.name, 'es', {sensitivity: 'base'})
  );

  const rows: Array<Array<string>> = [
    ['Nombre de la Vaca', 'Última Fecha de Parto'],
    ...sorted.map((cow) => [cow.name, cow.lastCalvingDate || '']),
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet['!cols'] = [{wch: 28}, {wch: 24}];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Registro de Vacas');

  const arrayBuffer = XLSX.write(workbook, {
    bookType: 'xlsx',
    type: 'array',
  }) as ArrayBuffer;

  return new Blob([arrayBuffer], {type: EXCEL_MIME});
}

export function buildCalvesWorkbookBlob(calves: CalfRecord[]): Blob {
  const sorted = [...calves].sort((a, b) => {
    const birthCompare = b.birthDate.localeCompare(a.birthDate);
    if (birthCompare !== 0) return birthCompare;
    return a.name.localeCompare(b.name, 'es', {sensitivity: 'base'});
  });

  const rows: Array<Array<string>> = [
    ['Nombre de la Cría', 'Fecha de Nacimiento', 'Madre'],
    ...sorted.map((calf) => [
      calf.name,
      calf.birthDate,
      calf.motherName || '',
    ]),
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet['!cols'] = [{wch: 28}, {wch: 22}, {wch: 24}];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Registro de Crías');

  const arrayBuffer = XLSX.write(workbook, {
    bookType: 'xlsx',
    type: 'array',
  }) as ArrayBuffer;

  return new Blob([arrayBuffer], {type: EXCEL_MIME});
}

export function buildExpensesWorkbookBlob(expenses: ExpenseRecord[]): Blob {
  const sorted = [...expenses].sort((a, b) => {
    const dateCompare = a.date.localeCompare(b.date);
    if (dateCompare !== 0) return dateCompare;
    return a.createdAt.localeCompare(b.createdAt);
  });

  const rows: Array<Array<string | number>> = [
    ['Fecha', 'Gasto', 'Valor ($)'],
    ...sorted.map((item) => [
      item.date,
      item.concept,
      Number(item.amount.toFixed(2)),
    ]),
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet['!cols'] = [{wch: 16}, {wch: 30}, {wch: 18}];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Gastos Finca');

  const arrayBuffer = XLSX.write(workbook, {
    bookType: 'xlsx',
    type: 'array',
  }) as ArrayBuffer;

  return new Blob([arrayBuffer], {type: EXCEL_MIME});
}

export function buildIncomesWorkbookBlob(incomes: IncomeRecord[]): Blob {
  const sorted = [...incomes].sort((a, b) => {
    const dateCompare = a.date.localeCompare(b.date);
    if (dateCompare !== 0) return dateCompare;
    return a.createdAt.localeCompare(b.createdAt);
  });

  const rows: Array<Array<string | number>> = [
    ['Fecha', 'Ingreso', 'Valor ($)'],
    ...sorted.map((item) => [
      item.date,
      item.concept,
      Number(item.amount.toFixed(2)),
    ]),
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet['!cols'] = [{wch: 16}, {wch: 30}, {wch: 18}];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Ingresos Finca');

  const arrayBuffer = XLSX.write(workbook, {
    bookType: 'xlsx',
    type: 'array',
  }) as ArrayBuffer;

  return new Blob([arrayBuffer], {type: EXCEL_MIME});
}

export function buildInvestmentsWorkbookBlob(
  investments: InvestmentRecord[]
): Blob {
  const sorted = [...investments].sort((a, b) => {
    const dateCompare = a.date.localeCompare(b.date);
    if (dateCompare !== 0) return dateCompare;
    return a.createdAt.localeCompare(b.createdAt);
  });

  const rows: Array<Array<string | number>> = [
    [
      'Fecha',
      'Categoría',
      'Detalle',
      'Valor Compra ($)',
      'Tipo Ajuste',
      'Ajuste Mensual ($)',
    ],
    ...sorted.map((item) => [
      item.date,
      item.category,
      item.concept,
      Number(item.purchaseAmount.toFixed(2)),
      item.adjustmentType === 'appreciation' ? 'Apreciación' : 'Depreciación',
      Number(item.monthlyAdjustment.toFixed(2)),
    ]),
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet['!cols'] = [
    {wch: 14},
    {wch: 22},
    {wch: 28},
    {wch: 18},
    {wch: 16},
    {wch: 18},
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Inversiones Finca');

  const arrayBuffer = XLSX.write(workbook, {
    bookType: 'xlsx',
    type: 'array',
  }) as ArrayBuffer;

  return new Blob([arrayBuffer], {type: EXCEL_MIME});
}

export function parseMilkWorkbookBuffer(buffer: ArrayBuffer): MilkRecord[] {
  const workbook = XLSX.read(buffer, {type: 'array', cellDates: true});
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
  });

  const now = new Date().toISOString();
  const parsed: MilkRecord[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row) || row.length < 2) continue;
    const rawDate = row[0];
    const rawLiters = row[1];

    if (
      i === 0 &&
      String(rawDate).toLowerCase().includes('fecha') &&
      String(rawLiters).toLowerCase().includes('litro')
    ) {
      continue;
    }

    const isoDate = normalizeExcelDate(rawDate);
    const litersNum = Number(String(rawLiters).replace(',', '.').trim());
    if (!isoDate || Number.isNaN(litersNum) || litersNum <= 0) continue;

    parsed.push({
      id: createRecordId(),
      date: isoDate,
      liters: Math.round(litersNum * 100) / 100,
      usesCurrentDate: false,
      createdAt: now,
      updatedAt: now,
    });
  }

  return parsed;
}

export function parseCowsWorkbookBuffer(buffer: ArrayBuffer): CowRecord[] {
  const workbook = XLSX.read(buffer, {type: 'array', cellDates: true});
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
  });

  const now = new Date().toISOString();
  const parsed: CowRecord[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row) || row.length < 1) continue;
    const rawName = String(row[0] ?? '').trim();
    const rawDate = row[1];

    if (
      i === 0 &&
      rawName.toLowerCase().includes('nombre') &&
      String(rawDate ?? '').toLowerCase().includes('parto')
    ) {
      continue;
    }

    if (!rawName) continue;
    const isoDate = normalizeExcelDate(rawDate);

    parsed.push({
      id: createRecordId(),
      name: rawName,
      lastCalvingDate: isoDate, // Puede ser '' cuando no se registró fecha de parto
      createdAt: now,
      updatedAt: now,
    });
  }

  return parsed;
}

export function parseCalvesWorkbookBuffer(buffer: ArrayBuffer): CalfRecord[] {
  const workbook = XLSX.read(buffer, {type: 'array', cellDates: true});
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
  });

  const now = new Date().toISOString();
  const parsed: CalfRecord[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row) || row.length < 2) continue;
    const rawName = String(row[0] ?? '').trim();
    const rawBirthDate = row[1];
    const rawMother = String(row[2] ?? '').trim();

    if (
      i === 0 &&
      rawName.toLowerCase().includes('nombre') &&
      String(rawBirthDate ?? '').toLowerCase().includes('nacimiento')
    ) {
      continue;
    }

    const isoDate = normalizeExcelDate(rawBirthDate);
    if (!rawName || !isoDate) continue;

    parsed.push({
      id: createRecordId(),
      name: rawName,
      birthDate: isoDate,
      motherName: rawMother || undefined,
      createdAt: now,
      updatedAt: now,
    });
  }

  return parsed;
}

export function parseExpensesWorkbookBuffer(
  buffer: ArrayBuffer
): ExpenseRecord[] {
  const workbook = XLSX.read(buffer, {type: 'array', cellDates: true});
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
  });

  const now = new Date().toISOString();
  const parsed: ExpenseRecord[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row) || row.length < 3) continue;
    const rawDate = row[0];
    const rawConcept = String(row[1] ?? '').trim();
    const rawAmount = row[2];

    if (
      i === 0 &&
      String(rawDate).toLowerCase().includes('fecha') &&
      rawConcept.toLowerCase().includes('gasto')
    ) {
      continue;
    }

    const isoDate = normalizeExcelDate(rawDate);
    const amountNum = Number(String(rawAmount).replace(',', '.').trim());
    if (!isoDate || !rawConcept || Number.isNaN(amountNum) || amountNum <= 0) {
      continue;
    }

    const matchedCategory = EXPENSE_CATEGORIES.find(
      (cat) => cat !== 'Otra' && cat.toLowerCase() === rawConcept.toLowerCase()
    );
    const category: ExpenseCategory = matchedCategory || 'Otra';

    parsed.push({
      id: createRecordId(),
      date: isoDate,
      category,
      customName: matchedCategory ? undefined : rawConcept,
      concept: rawConcept,
      amount: Math.round(amountNum * 100) / 100,
      createdAt: now,
      updatedAt: now,
    });
  }

  return parsed;
}

export function parseIncomesWorkbookBuffer(
  buffer: ArrayBuffer
): IncomeRecord[] {
  const workbook = XLSX.read(buffer, {type: 'array', cellDates: true});
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
  });

  const now = new Date().toISOString();
  const parsed: IncomeRecord[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row) || row.length < 3) continue;
    const rawDate = row[0];
    const rawConcept = String(row[1] ?? '').trim();
    const rawAmount = row[2];

    if (
      i === 0 &&
      String(rawDate).toLowerCase().includes('fecha') &&
      rawConcept.toLowerCase().includes('ingreso')
    ) {
      continue;
    }

    const isoDate = normalizeExcelDate(rawDate);
    const amountNum = Number(String(rawAmount).replace(',', '.').trim());
    if (!isoDate || !rawConcept || Number.isNaN(amountNum) || amountNum <= 0) {
      continue;
    }

    const matchedCategory = INCOME_CATEGORIES.find(
      (cat) => cat !== 'Otro' && cat.toLowerCase() === rawConcept.toLowerCase()
    );
    const category: IncomeCategory = matchedCategory || 'Otro';

    parsed.push({
      id: createRecordId(),
      date: isoDate,
      category,
      customName: matchedCategory ? undefined : rawConcept,
      concept: rawConcept,
      amount: Math.round(amountNum * 100) / 100,
      createdAt: now,
      updatedAt: now,
    });
  }

  return parsed;
}

export function parseInvestmentsWorkbookBuffer(
  buffer: ArrayBuffer
): InvestmentRecord[] {
  const workbook = XLSX.read(buffer, {type: 'array', cellDates: true});
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
  });

  const now = new Date().toISOString();
  const parsed: InvestmentRecord[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row) || row.length < 4) continue;
    const rawDate = row[0];
    const rawCategory = String(row[1] ?? '').trim();
    const rawConcept = String(row[2] ?? '').trim();
    const rawPurchase = row[3];
    const rawAdjType = String(row[4] ?? '').trim().toLowerCase();
    const rawMonthly = row[5];

    if (
      i === 0 &&
      String(rawDate).toLowerCase().includes('fecha') &&
      rawCategory.toLowerCase().includes('categor')
    ) {
      continue;
    }

    const isoDate = normalizeExcelDate(rawDate);
    const purchaseNum = Number(String(rawPurchase).replace(',', '.').trim());
    const monthlyNum = Number(
      String(rawMonthly ?? '0').replace(',', '.').trim()
    );
    if (
      !isoDate ||
      !rawConcept ||
      Number.isNaN(purchaseNum) ||
      purchaseNum <= 0
    ) {
      continue;
    }

    const category: InvestmentCategory =
      rawCategory.toLowerCase().includes('animal')
        ? 'Animales'
        : 'Maquinaria y equipos';

    const adjustmentType: InvestmentAdjustmentType =
      category === 'Animales' && rawAdjType.includes('apreci')
        ? 'appreciation'
        : 'depreciation';

    parsed.push({
      id: createRecordId(),
      date: isoDate,
      category,
      concept: rawConcept,
      purchaseAmount: Math.round(purchaseNum * 100) / 100,
      adjustmentType,
      monthlyAdjustment:
        Number.isNaN(monthlyNum) || monthlyNum < 0
          ? 0
          : Math.round(monthlyNum * 100) / 100,
      createdAt: now,
      updatedAt: now,
    });
  }

  return parsed;
}

export function triggerLocalExcelDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

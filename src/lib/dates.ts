export function getTodayLocalISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateSpanish(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return isoDate || 'Sin fecha';
  }
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeSpanish(isoTimestamp?: string): string {
  if (!isoTimestamp) return 'Sin sincronizar';
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return 'Sin sincronizar';
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function describeDaysSince(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const [y1, m1, d1] = isoDate.split('-').map(Number);
  const [y2, m2, d2] = getTodayLocalISO().split('-').map(Number);
  const target = new Date(y1, m1 - 1, d1).getTime();
  const today = new Date(y2, m2 - 1, d2).getTime();
  const diffDays = Math.round((today - target) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Hoy';
  if (diffDays === 1) return 'Hace 1 día';
  if (diffDays > 1) return `Hace ${diffDays} días`;
  if (diffDays === -1) return 'Mañana';
  return `En ${Math.abs(diffDays)} días`;
}

export function getCurrentYearMonth(): string {
  return getTodayLocalISO().slice(0, 7);
}

export function formatMonthYearSpanish(yearMonth: string): string {
  if (!yearMonth || !/^\d{4}-\d{2}$/.test(yearMonth)) {
    return yearMonth || 'Sin mes';
  }
  const [year, month] = yearMonth.split('-').map(Number);
  const date = new Date(year, month - 1, 1);
  const formatted = new Intl.DateTimeFormat('es-CO', {
    month: 'long',
    year: 'numeric',
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function enumerateYearMonths(startYM: string, endYM: string): string[] {
  if (
    !/^\d{4}-\d{2}$/.test(startYM) ||
    !/^\d{4}-\d{2}$/.test(endYM) ||
    startYM > endYM
  ) {
    return [];
  }
  const [startY, startM] = startYM.split('-').map(Number);
  const [endY, endM] = endYM.split('-').map(Number);
  const result: string[] = [];
  let y = startY;
  let m = startM;
  let guard = 0;
  while ((y < endY || (y === endY && m <= endM)) && guard < 600) {
    result.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    guard += 1;
  }
  return result;
}

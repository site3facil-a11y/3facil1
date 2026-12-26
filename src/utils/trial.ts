export const TRIAL_TIMEZONE = 'America/Belem';
export const TRIAL_MONTHS = 3;
export const TRIAL_MONTHLY_FEE = 30;
export const TRIAL_MONTHLY_FEE_LABEL = 'R$ 30,00/mês';

export interface CalendarDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

export interface TrialWindow {
  trialStartedAt: string; // ISO UTC da criação da conta
  trialStartDate: string; // YYYY-MM-DD em America/Belem
  trialEndsAt: string; // YYYY-MM-DD em America/Belem (3 meses corridos)
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatYmd(parts: CalendarDateParts): string {
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

export function getDatePartsInBelem(date: Date = new Date()): CalendarDateParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: TRIAL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const year = Number(parts.find((p) => p.type === 'year')?.value);
  const month = Number(parts.find((p) => p.type === 'month')?.value);
  const day = Number(parts.find((p) => p.type === 'day')?.value);
  return { year, month, day };
}

export function getTodayInBelem(now: Date = new Date()): string {
  return formatYmd(getDatePartsInBelem(now));
}

export function addCalendarMonths(parts: CalendarDateParts, monthsToAdd: number): CalendarDateParts {
  const totalMonths = parts.year * 12 + (parts.month - 1) + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonthIndex = ((totalMonths % 12) + 12) % 12; // 0-11
  const targetMonth = targetMonthIndex + 1;

  // Último dia do mês alvo (para evitar transbordo ex.: 30/11 + 3m -> 28/02)
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonthIndex + 1, 0)).getUTCDate();
  const targetDay = Math.min(parts.day, lastDayOfTargetMonth);

  return {
    year: targetYear,
    month: targetMonth,
    day: targetDay,
  };
}

/**
 * Normaliza valor vindo do banco (Date ou string ISO/YYYY-MM-DD) para YYYY-MM-DD
 * sem deslocamento indevido de fuso horário.
 */
export function normalizeYmdDate(value?: string | Date | null): string | null {
  if (!value) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
    if (ymdMatch) {
      return `${ymdMatch[1]}-${ymdMatch[2]}-${ymdMatch[3]}`;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return getTodayInBelem(parsed);
    }
    return null;
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    // O driver pg converte colunas DATE para Date na meia-noite local; extrair componentes UTC/local com segurança
    return `${value.getUTCFullYear()}-${pad2(value.getUTCMonth() + 1)}-${pad2(value.getUTCDate())}`;
  }
  return null;
}

/**
 * Calcula início e término dos 3 meses corridos de degustação no fuso America/Belem.
 */
export function computeTrialWindow(startInput: Date | string = new Date()): TrialWindow {
  const startDate = startInput instanceof Date ? startInput : new Date(startInput);
  const safeDate = Number.isNaN(startDate.getTime()) ? new Date() : startDate;
  const startParts = getDatePartsInBelem(safeDate);
  const endParts = addCalendarMonths(startParts, TRIAL_MONTHS);

  return {
    trialStartedAt: safeDate.toISOString(),
    trialStartDate: formatYmd(startParts),
    trialEndsAt: formatYmd(endParts),
  };
}

/**
 * Formata YYYY-MM-DD ou ISO em DD/MM/YYYY respeitando America/Belem.
 */
export function formatTrialDateBr(value?: string | Date | null): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    // Se vier exatamente como YYYY-MM-DD (ex.: trial_ends_at), formata direto sem conversão de fuso
    const exactYmd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (exactYmd) {
      return `${exactYmd[3]}/${exactYmd[2]}/${exactYmd[1]}`;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      const p = getDatePartsInBelem(parsed);
      return `${pad2(p.day)}/${pad2(p.month)}/${p.year}`;
    }
    return trimmed;
  }
  const ymd = normalizeYmdDate(value);
  return ymd ? formatTrialDateBr(ymd) : '';
}

/**
 * Verifica se a degustação já atingiu ou ultrapassou a data final no fuso America/Belem.
 */
export function isTrialExpired(trialEndsAt?: string | null, now: Date = new Date()): boolean {
  const endYmd = normalizeYmdDate(trialEndsAt);
  if (!endYmd) return false;
  return getTodayInBelem(now) >= endYmd;
}

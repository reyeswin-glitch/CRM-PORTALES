/**
 * Utilidades de fecha y hora sincronizadas estrictamente con la
 * zona horaria de Ecuador: America/Guayaquil (UTC-5, sin horario de verano).
 */

export const ECUADOR_TIMEZONE = 'America/Guayaquil';

/**
 * Feriados nacionales oficiales de Ecuador para 2026 y recurrentes.
 */
export const ECUADOR_HOLIDAYS_2026: string[] = [
  '2026-01-01', // Año Nuevo
  '2026-02-16', // Carnaval
  '2026-02-17', // Carnaval
  '2026-04-03', // Viernes Santo
  '2026-05-01', // Día del Trabajo
  '2026-05-22', // Batalla de Pichincha
  '2026-08-10', // Primer Grito de Independencia
  '2026-10-09', // Independencia de Guayaquil
  '2026-11-02', // Día de Difuntos
  '2026-11-03', // Independencia de Cuenca
  '2026-12-25', // Navidad
];

export interface EcuadorDateTime {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hours: number; // 0-23
  minutes: number; // 0-59
  seconds: number; // 0-59
  dayOfWeek: number; // 0 (Domingo) - 6 (Sábado)
  dateStr: string; // YYYY-MM-DD
  timeStr: string; // HH:mm
  secondsStr: string; // HH:mm:ss
  totalMinutes: number; // hours * 60 + minutes
  formattedTime12: string; // ej. "05:01 PM"
  isWorkday: boolean;
  isHoliday: boolean;
  holidayName?: string;
}

export function isEcuadorHolidayDateStr(dateStr: string): boolean {
  return ECUADOR_HOLIDAYS_2026.includes(dateStr);
}

/**
 * Obtiene la descomposición exacta de fecha y hora en America/Guayaquil (UTC-5).
 */
export function getEcuadorDateTime(referenceDate: Date = new Date()): EcuadorDateTime {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: ECUADOR_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    weekday: 'short',
  });

  const parts = formatter.formatToParts(referenceDate);
  const partMap: Record<string, string> = {};
  for (const p of parts) {
    partMap[p.type] = p.value;
  }

  const year = parseInt(partMap.year, 10);
  const month = parseInt(partMap.month, 10);
  const day = parseInt(partMap.day, 10);
  let hours = parseInt(partMap.hour, 10);
  if (hours === 24) hours = 0;
  const minutes = parseInt(partMap.minute, 10);
  const seconds = parseInt(partMap.second, 10);

  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayOfWeek = Math.max(0, weekdays.indexOf(partMap.weekday));

  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const hh = String(hours).padStart(2, '0');
  const min = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  const dateStr = `${year}-${mm}-${dd}`;
  const timeStr = `${hh}:${min}`;
  const secondsStr = `${hh}:${min}:${ss}`;
  const totalMinutes = hours * 60 + minutes;

  const isHoliday = isEcuadorHolidayDateStr(dateStr);
  const isWorkday = dayOfWeek !== 0 && dayOfWeek !== 6 && !isHoliday;

  const hour12Num = hours % 12 || 12;
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const formattedTime12 = `${String(hour12Num).padStart(2, '0')}:${min}:${ss} ${ampm}`;

  return {
    year,
    month,
    day,
    hours,
    minutes,
    seconds,
    dayOfWeek,
    dateStr,
    timeStr,
    secondsStr,
    totalMinutes,
    formattedTime12,
    isWorkday,
    isHoliday,
  };
}

/**
 * Retorna la fecha actual en Ecuador en formato "YYYY-MM-DD".
 */
export function getEcuadorDateString(date: Date = new Date()): string {
  return getEcuadorDateTime(date).dateStr;
}

/**
 * Retorna la hora actual en Ecuador en formato "HH:mm".
 */
export function getEcuadorTimeString(date: Date = new Date()): string {
  return getEcuadorDateTime(date).timeStr;
}

/**
 * Retorna true si en Ecuador es fin de semana (Sábado/Domingo) o Feriado Nacional.
 */
export function isEcuadorNonWorkingDay(date: Date = new Date()): boolean {
  const dt = getEcuadorDateTime(date);
  return !dt.isWorkday;
}

/**
 * Construye un EcuadorDateTime de referencia para una fecha específica "YYYY-MM-DD".
 * - Si coincide con la fecha actual en Ecuador, retorna liveNow (hora real en vivo).
 * - Si es una fecha pasada, asume jornada finalizada (17:05) para evaluar estatus definitivo del día.
 * - Si es una fecha futura, asume jornada en curso (09:00).
 */
export function getEcuadorDateTimeForDateStr(
  dateStr: string,
  liveNow: EcuadorDateTime = getEcuadorDateTime()
): EcuadorDateTime {
  if (!dateStr || dateStr === liveNow.dateStr) {
    return liveNow;
  }

  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return liveNow;
  }

  const [year, month, day] = parts;
  const localRef = new Date(year, month - 1, day, 12, 0, 0, 0);
  const dayOfWeek = localRef.getDay();
  const isHoliday = isEcuadorHolidayDateStr(dateStr);
  const isWorkday = dayOfWeek !== 0 && dayOfWeek !== 6 && !isHoliday;

  const isPast = dateStr < liveNow.dateStr;
  const hours = isPast ? 17 : 9;
  const minutes = isPast ? 5 : 0;
  const seconds = 0;
  const totalMinutes = hours * 60 + minutes;
  const hh = String(hours).padStart(2, '0');
  const min = String(minutes).padStart(2, '0');

  return {
    year,
    month,
    day,
    hours,
    minutes,
    seconds,
    dayOfWeek,
    dateStr,
    timeStr: `${hh}:${min}`,
    secondsStr: `${hh}:${min}:00`,
    totalMinutes,
    formattedTime12: isPast ? '05:05:00 PM' : '09:00:00 AM',
    isWorkday,
    isHoliday,
  };
}


import { CalendarEvent } from '../types';

export function formatDateSpanish(dateStr: string): string {
  try {
    const [year, month, day] = dateStr.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.toLocaleDateString('es-ES', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

export function shiftDateStr(dateStr: string, deltaDays: number): string {
  try {
    const [year, month, day] = dateStr.split('-').map(Number);
    if (!year || !month || !day) return dateStr;
    const d = new Date(year, month - 1, day + deltaDays, 12, 0, 0, 0);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  } catch {
    return dateStr;
  }
}

export function formatShortDateDDMMYYYY(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split('-');
    if (!y || !m || !d) return dateStr;
    return `${d}/${m}/${y}`;
  } catch {
    return dateStr;
  }
}

export const SPANISH_MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

/**
 * Returns current month string in YYYY-MM format in Ecuador (America/Guayaquil UTC-5)
 */
export function getCurrentMonthString(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Guayaquil',
    year: 'numeric',
    month: '2-digit',
  });
  return formatter.format(new Date());
}

/**
 * Formats YYYY-MM into Spanish e.g. 'Octubre 2026'
 */
export function formatMonthSpanish(monthStr: string): string {
  if (!monthStr || monthStr === 'all') return 'Todos los Meses (Histórico)';
  try {
    const [yearStr, monthNumStr] = monthStr.split('-');
    const monthNum = parseInt(monthNumStr, 10);
    const monthName = SPANISH_MONTH_NAMES[monthNum - 1] || monthNumStr;
    return `${monthName} ${yearStr}`;
  } catch {
    return monthStr;
  }
}

/**
 * Calculates YYYY-MM with month offset (e.g. -1 for previous month, +1 for next month)
 */
export function getOffsetMonthString(monthStr: string, offsetMonths: number): string {
  try {
    const [year, month] = monthStr.split('-').map(Number);
    const d = new Date(year, month - 1 + offsetMonths, 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  } catch {
    return monthStr;
  }
}

/**
 * Returns true if the provided monthStr corresponds to the current real-world month
 */
export function isCurrentMonth(monthStr: string): boolean {
  return monthStr === getCurrentMonthString();
}

/**
 * Counts Monday-Friday working days in a YYYY-MM month (defaults to 22 if invalid).
 */
export function getWorkingDaysInMonth(monthStr: string): number {
  try {
    if (!monthStr || !monthStr.includes('-')) return 22;
    const [year, month] = monthStr.split('-').map(Number);
    if (!year || !month) return 22;
    const daysInMonth = new Date(year, month, 0).getDate();
    let workdays = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const dow = new Date(year, month - 1, d).getDay();
      if (dow !== 0 && dow !== 6) workdays++;
    }
    return Math.max(1, workdays);
  } catch {
    return 22;
  }
}

const PURGED_HISTORICAL_MONTHS = new Set<string>(['2026-08', '2026-09']);

/**
 * Returns a sorted unique list of YYYY-MM strings present in logs and recent months
 */
export function getAvailableMonthsList(logs: { date: string }[], currentMonth: string = getCurrentMonthString()): string[] {
  const monthSet = new Set<string>();
  if (currentMonth) {
    monthSet.add(currentMonth);
    [-1, -2, -3].forEach((offset) => {
      const m = getOffsetMonthString(currentMonth, offset);
      if (!PURGED_HISTORICAL_MONTHS.has(m)) {
        monthSet.add(m);
      }
    });
  }

  logs.forEach((l) => {
    if (l.date && l.date.length >= 7) {
      const m = l.date.substring(0, 7);
      if (!PURGED_HISTORICAL_MONTHS.has(m)) {
        monthSet.add(m);
      }
    }
  });

  return Array.from(monthSet).sort((a, b) => b.localeCompare(a));
}

export function createGoogleCalendarUrl(event: CalendarEvent): string {
  const [year, month, day] = event.date.split('-').map(Number);
  const [hours, minutes] = event.time.split(':').map(Number);
  
  const startDate = new Date(year, month - 1, day, hours, minutes);
  const endDate = new Date(startDate.getTime() + event.durationMinutes * 60000);

  const formatGCalDate = (d: Date) => {
    return d.toISOString().replace(/-|:|\.\d\d\d/g, '');
  };

  const datesParam = `${formatGCalDate(startDate)}/${formatGCalDate(endDate)}`;
  const titleParam = encodeURIComponent(`[VentasSync] ${event.title}`);
  const detailsParam = encodeURIComponent(
    `Cliente: ${event.clientName} (${event.company})\nTipo: ${event.type}\nNotas: ${event.notes}\nUbicación/Enlace: ${event.locationOrLink}`
  );
  const locationParam = encodeURIComponent(event.locationOrLink || 'Llamada / Google Meet');

  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${titleParam}&dates=${datesParam}&details=${detailsParam}&location=${locationParam}`;
}

export function generateIcsFileContent(events: CalendarEvent[]): string {
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  const formatIcsDate = (dateStr: string, timeStr: string, durationMin = 0) => {
    const [y, m, d] = dateStr.split('-').map(Number);
    const [hr, min] = timeStr.split(':').map(Number);
    const dt = new Date(y, m - 1, d, hr, min + durationMin);
    return `${dt.getUTCFullYear()}${pad(dt.getUTCMonth() + 1)}${pad(dt.getUTCDate())}T${pad(dt.getUTCHours())}${pad(dt.getUTCMinutes())}00Z`;
  };

  const nowStr = `${new Date().getUTCFullYear()}${pad(new Date().getUTCMonth() + 1)}${pad(new Date().getUTCDate())}T${pad(new Date().getUTCHours())}${pad(new Date().getUTCMinutes())}00Z`;

  let ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//VentasSync CRM//Seguimiento Comercial//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:VentasSync - Seguimiento de Clientes',
  ];

  events.forEach((evt) => {
    const dtStart = formatIcsDate(evt.date, evt.time, 0);
    const dtEnd = formatIcsDate(evt.date, evt.time, evt.durationMinutes);
    const description = `Cliente: ${evt.clientName} (${evt.company})\\nTipo: ${evt.type}\\nNotas: ${evt.notes.replace(/\n/g, '\\n')}`;

    ics.push(
      'BEGIN:VEVENT',
      `UID:${evt.id}@ventassync.app`,
      `DTSTAMP:${nowStr}`,
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `SUMMARY:[VentasSync] ${evt.title}`,
      `DESCRIPTION:${description}`,
      `LOCATION:${evt.locationOrLink}`,
      'STATUS:CONFIRMED',
      'END:VEVENT'
    );
  });

  ics.push('END:VCALENDAR');
  return ics.join('\r\n');
}

export function downloadCalendarIcs(events: CalendarEvent[], filename = 'seguimiento_ventas.ics'): void {
  const content = generateIcsFileContent(events);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

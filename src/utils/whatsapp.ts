import { Seller, DailyProductionLog, WhatsAppAlertConfig } from '../types';
import { 
  ECUADOR_TIMEZONE, 
  ECUADOR_HOLIDAYS_2026, 
  EcuadorDateTime, 
  getEcuadorDateTime, 
  getEcuadorDateTimeForDateStr,
  getEcuadorDateString, 
  getEcuadorTimeString,
  isEcuadorNonWorkingDay
} from './ecuadorTime';

export { 
  ECUADOR_TIMEZONE, 
  ECUADOR_HOLIDAYS_2026, 
  getEcuadorDateTime, 
  getEcuadorDateTimeForDateStr,
  getEcuadorDateString, 
  getEcuadorTimeString,
  isEcuadorNonWorkingDay
};
export type { EcuadorDateTime };

export function isEcuadorHoliday(date: Date = new Date()): boolean {
  return getEcuadorDateTime(date).isHoliday;
}

/**
 * Retorna true si es día laboral hábil en Ecuador (Lunes a Viernes, excluyendo feriados nacionales).
 * Sábados, domingos y feriados devuelven false (No Laborable).
 */
export function isEcuadorWorkday(date: Date = new Date()): boolean {
  return getEcuadorDateTime(date).isWorkday;
}

/**
 * Retorna true si la fecha corresponde a día laborable en Ecuador.
 */
export function isBusinessDay(date: Date = new Date()): boolean {
  return isEcuadorWorkday(date);
}

export function playAlertSound(): void {
  try {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    
    // Play a friendly dual-tone notification chime
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, now); // D5
    osc1.frequency.exponentialRampToValueAtTime(880, now + 0.15); // A5

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(440, now);
    osc2.frequency.exponentialRampToValueAtTime(659.25, now + 0.18); // E5

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.45);
    osc2.stop(now + 0.45);
  } catch (err) {
    console.warn('Audio chime could not play:', err);
  }
}

export type RepStatusState = 'al_dia' | 'cero_ventas' | 'pendiente' | 'no_laborable';

export interface RepStatusResult {
  seller: Seller;
  hasReportedToday: boolean;
  totalSalesToday: number;
  totalActivitiesToday: number;
  logsToday: DailyProductionLog[];
  salesCountToday: number;
  lastLogTime: string | null;
  statusKey: RepStatusState;
  statusLabel: string;
  isWorkday: boolean;
}

/**
 * Calcula el estatus exacto para cada vendedor según las reglas oficiales de negocio (Ecuador UTC-5):
 * 
 * 1. Reinicio diario (00:01):
 *    - A las 00:01 todos los vendedores pasan a "Pendiente" (o "No Laborable" en fines de semana/feriados).
 * 
 * 2. Paso a "Al Día":
 *    - Cuando un vendedor registra al menos una aprobación durante el día, su estatus cambia a "Al Día".
 *    - Una vez en "Al Día", permanece así hasta las 00:01 del día siguiente (firme e irreversible).
 *    - Si un vendedor en "Cero ventas" registra una aprobación después de las 17:01, pasa inmediatamente a "Al Día".
 * 
 * 3. Estatus "Cero ventas":
 *    - A las 17:01, todo vendedor que no haya registrado ninguna aprobación en el día pasa a "Cero ventas".
 *    - Permanece en "Cero ventas" hasta las 00:00 (el reinicio de las 00:01 lo devuelve a "Pendiente").
 * 
 * 4. Fines de semana y feriados:
 *    - Se pausa el estatus marcando "No Laborable" (o "Feriado Ecuador").
 */
export function getRepStatusToday(
  seller: Seller,
  logs: DailyProductionLog[],
  targetDate?: string,
  referenceNow?: Date | EcuadorDateTime
): RepStatusResult {
  const dt: EcuadorDateTime = 
    referenceNow && 'dateStr' in referenceNow 
      ? referenceNow 
      : getEcuadorDateTime(referenceNow instanceof Date ? referenceNow : new Date());

  const effectiveDate = targetDate || dt.dateStr;

  const sellerLogsToday = logs.filter(
    (l) => l.sellerId === seller.id && l.date === effectiveDate
  );

  // Considera como aprobación tanto "cotizacion_aprobada" como "venta_cerrada"
  const approvalLogsToday = sellerLogsToday.filter(
    (l) => (l.activityType === 'venta_cerrada' || l.activityType === 'cotizacion_aprobada') && l.amount > 0
  );
  const totalSalesToday = approvalLogsToday.reduce((sum, l) => sum + l.amount, 0);
  const totalActivitiesToday = sellerLogsToday.length;
  const hasReportedToday = approvalLogsToday.length > 0;

  let statusKey: RepStatusState = 'pendiente';
  let statusLabel = 'Pendiente';

  // Regla 1: Fin de semana o feriado en Ecuador -> Pausar estatus en No Laborable
  if (!dt.isWorkday) {
    statusKey = 'no_laborable';
    statusLabel = dt.isHoliday ? 'Feriado Ecuador' : 'No Laborable';
  } else if (hasReportedToday) {
    // Regla 2: Al menos 1 aprobación registrada hoy -> "Al Día"
    // Firme hasta las 00:01 del día siguiente. Si registró después de 17:01, pasa a Al Día.
    statusKey = 'al_dia';
    statusLabel = 'Al día';
  } else {
    // Regla 3: Día hábil sin aprobaciones registradas en el día
    // - De 00:01 hasta 17:00 (y 00:00 - 00:01 reinicio) -> "Pendiente"
    // - A partir de las 17:01 (1021 minutos o más) hasta las 00:00 -> "Cero ventas"
    const cutoffMinutes = 17 * 60 + 1; // 17:01 = 1021 minutos

    if (dt.totalMinutes >= cutoffMinutes) {
      statusKey = 'cero_ventas';
      statusLabel = 'Cero ventas';
    } else {
      statusKey = 'pendiente';
      statusLabel = 'Pendiente';
    }
  }

  return {
    seller,
    hasReportedToday,
    totalSalesToday,
    totalActivitiesToday,
    logsToday: sellerLogsToday,
    salesCountToday: approvalLogsToday.length,
    lastLogTime: sellerLogsToday.length > 0 ? sellerLogsToday[sellerLogsToday.length - 1].time : null,
    statusKey,
    statusLabel,
    isWorkday: dt.isWorkday,
  };
}

export function generateWhatsAppReminderMessage(
  seller: Seller,
  config: WhatsAppAlertConfig,
  salesToday: number,
  hasReported: boolean
): string {
  // If user configured a custom template with variables
  if (config.messageTemplate && config.messageTemplate.includes('{NOMBRE}')) {
    const appUrl = window.location.href;
    const estado = hasReported ? 'Al día' : 'Pendiente';
    const ventasTxt = salesToday === 0 ? '"0" (CERO USD)' : `"${salesToday.toLocaleString('es-ES')} USD"`;
    return config.messageTemplate
      .replace('{NOMBRE}', seller.name)
      .replace('{ESTADO}', estado)
      .replace('{VENTAS_HOY}', ventasTxt)
      .replace('{APP_URL}', appUrl);
  }

  // Exact message requested by the user
  if (salesToday === 0) {
    return 'Sus Ventas actuales son "0" (CERO USD) favor confirmar';
  }
  return `Sus Ventas actuales son "${salesToday.toLocaleString('es-ES')}" (USD) favor confirmar`;
}

export function getWhatsAppDirectUrl(phone: string, text: string): string {
  const cleanPhone = phone.replace(/[^0-9]/g, '');
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
}

export function generateDailyWhatsAppExecutiveReport(
  sellers: Seller[],
  logs: DailyProductionLog[],
  date: string = getEcuadorDateString()
): string {
  const todayLogs = logs.filter((l) => l.date === date);
  const totalRevenue = todayLogs.reduce((sum, l) => sum + l.amount, 0);
  const totalClosedDeals = todayLogs.filter((l) => l.activityType === 'venta_cerrada').length;

  let report = `📊 *REPORTE DIARIO DE PRODUCCIÓN Y VENTAS*\n`;
  report += `📅 Fecha: ${date} (Cierre 17:00 - Ecuador UTC-5)\n`;
  report += `💰 *Venta Total Equipo: $${totalRevenue.toLocaleString('es-ES')}* (${totalClosedDeals} cierres)\n`;
  report += `━━━━━━━━━━━━━━━━━━━━━\n\n`;

  sellers.forEach((seller) => {
    const sLogs = todayLogs.filter((l) => l.sellerId === seller.id);
    const sRevenue = sLogs.reduce((sum, l) => sum + l.amount, 0);
    const repStatus = getRepStatusToday(seller, logs, date);
    
    let statusBadge = '🟡 Pendiente';
    if (repStatus.statusKey === 'al_dia') {
      statusBadge = '🟢 Al día';
    } else if (repStatus.statusKey === 'cero_ventas') {
      statusBadge = '🔴 Cero ventas';
    } else if (repStatus.statusKey === 'no_laborable') {
      statusBadge = `⚪ ${repStatus.statusLabel}`;
    }

    report += `${statusBadge} *${seller.name}* (${seller.dealerCompany})\n`;
    report += `  • Estatus: ${repStatus.statusLabel}\n`;
    report += `  • Producción: ${sLogs.length} actividades registradas\n`;
    report += `  • Facturado hoy: $${sRevenue.toLocaleString('es-ES')}\n`;
    
    if (sLogs.length > 0) {
      report += `  • Clientes atendidos:\n`;
      sLogs.forEach((l) => {
        const amountTxt = l.amount > 0 ? ` ($${l.amount.toLocaleString('es-ES')})` : '';
        report += `     - ${l.clientCompany}: ${l.productService || l.activityType}${amountTxt}\n`;
      });
    } else {
      if (repStatus.statusKey === 'cero_ventas') {
        report += `  • ⚠️ Cero ventas registradas al cierre (17:01+).\n`;
      } else {
        report += `  • ⚠️ Sin registros de producción al cierre.\n`;
      }
    }
    report += `\n`;
  });

  report += `━━━━━━━━━━━━━━━━━━━━━\n`;
  report += `⚡ Generado automáticamente por VentasSync CRM`;

  return report;
}

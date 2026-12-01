import React from 'react';
import { 
  Camera, 
  CheckCircle2, 
  Calendar, 
  XCircle, 
  AlertTriangle, 
  ChevronDown, 
  Send,
  Trash2
} from 'lucide-react';
import { Seller, SellerId, DailyProductionLog } from '../types';
import { getRepStatusToday, getEcuadorDateTime, getEcuadorDateTimeForDateStr } from '../utils/whatsapp';
import { formatMonthSpanish, getWorkingDaysInMonth, isCurrentMonth } from '../utils/calendar';

interface UnifiedClosingControlSectionProps {
  sellers: Seller[];
  companySellers: Seller[];
  logs: DailyProductionLog[];
  selectedMonth: string;
  selectedDate?: string | null;
  selectedSellerId: SellerId | 'all';
  todayDateStr: string;
  ecuadorTime: ReturnType<typeof getEcuadorDateTime>;
  isWeekend: boolean;
  currentWorkdayElapsedHours: number;
  expandedSellerRecords: string | null;
  setExpandedSellerRecords: React.Dispatch<React.SetStateAction<string | null>>;
  onSelectSeller: (id: SellerId | 'all') => void;
  onOpenLogModal: (sellerId?: string) => void;
  onOpenAlertModal?: () => void;
  onOpenAvatarModal?: (sellerId?: SellerId) => void;
  onNavigateToGoals?: () => void;
  onTriggerSimulation?: () => void;
  onSendWhatsAppAlert: (seller: Seller, todaySellerTotal: number, isUpToDate: boolean) => void;
  onSimulateAlert: () => void;
  onDeleteApproval?: (log: DailyProductionLog) => void;
}

export const UnifiedClosingControlSection: React.FC<UnifiedClosingControlSectionProps> = React.memo(({
  companySellers,
  logs,
  selectedMonth,
  selectedDate = null,
  selectedSellerId,
  todayDateStr,
  ecuadorTime,
  currentWorkdayElapsedHours,
  expandedSellerRecords,
  setExpandedSellerRecords,
  onSelectSeller,
  onOpenLogModal,
  onOpenAvatarModal,
  onSendWhatsAppAlert,
  onDeleteApproval,
}) => {
  const isDayFilter = Boolean(selectedDate);
  const targetDateStr = selectedDate || todayDateStr;
  const isCurrentSelectedMonth = isCurrentMonth(selectedMonth);
  const showDayHighlight = isDayFilter || isCurrentSelectedMonth;
  const isAllMonths = selectedMonth === 'all';
  const periodLabel = isDayFilter && selectedDate ? selectedDate : formatMonthSpanish(selectedMonth);

  // Calcular horas hábiles del periodo histórico revisado sin usar el reloj del día de hoy
  const periodWorkHours = (() => {
    if (isDayFilter) {
      return selectedDate === todayDateStr ? currentWorkdayElapsedHours : 8.5;
    }
    if (isCurrentSelectedMonth) return currentWorkdayElapsedHours;
    if (isAllMonths) {
      const uniqueMonths = new Set(
        logs.map((l) => (l.date && l.date.length >= 7 ? l.date.substring(0, 7) : '')).filter(Boolean)
      );
      const totalDays = Array.from(uniqueMonths).reduce((sum, m) => sum + getWorkingDaysInMonth(m), 0);
      return Math.max(8.5, (totalDays || 22) * 8.5);
    }
    return getWorkingDaysInMonth(selectedMonth) * 8.5;
  })();

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
      {/* Grid de Tarjetas Unificadas (1 por vendedor) */}
      <div className={`grid grid-cols-1 ${companySellers.length === 1 ? 'md:grid-cols-1 max-w-md' : companySellers.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'} gap-5 items-stretch`}>
        {companySellers.map((seller) => {
          // Logs estrictamente del periodo seleccionado (o del día específico si está activo)
          const sLogs = logs.filter(
            (l) =>
              l.sellerId === seller.id &&
              (isDayFilter
                ? l.date === selectedDate
                : isAllMonths || (l.date && l.date.startsWith(selectedMonth)))
          );
          const sClosedLogs = sLogs
            .filter((l) => (l.activityType === 'venta_cerrada' || l.activityType === 'cotizacion_aprobada') && l.amount > 0)
            .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));

          const sRevenue = sClosedLogs.reduce((sum, l) => sum + l.amount, 0);
          const sPercent = Math.min(100, Math.round((sRevenue / seller.monthlyTarget) * 100));
          // Comisión estimada: 20% de las ventas totales y de ese resultante el 10%
          const sCommissions = Math.round((sRevenue * 0.20) * 0.10);
          const sDeals = sClosedLogs.length;
          const sAvgTicket = sDeals > 0 ? Math.round(sRevenue / sDeals) : 0;
          const isSelected = selectedSellerId === seller.id;

          // Logs y aprobaciones del día consultado (hoy en mes actual, o selectedDate)
          const sellerTodayLogs = showDayHighlight
            ? logs.filter(
                (l) => l.sellerId === seller.id && l.date === targetDateStr && (l.activityType === 'venta_cerrada' || l.activityType === 'cotizacion_aprobada') && l.amount > 0
              )
            : [];
          const todaySellerTotal = sellerTodayLogs.reduce((sum, l) => sum + (l.amount || 0), 0);
          const sellerActivitiesToday = showDayHighlight
            ? logs.filter((l) => l.sellerId === seller.id && l.date === targetDateStr).length
            : 0;

          // Estatus oficial del asesor para el día evaluado
          const referenceDayTime = getEcuadorDateTimeForDateStr(targetDateStr, ecuadorTime);
          const repStatus = showDayHighlight
            ? getRepStatusToday(seller, logs, targetDateStr, referenceDayTime)
            : null;
          const isZeroSales = repStatus?.statusKey === 'cero_ventas';
          const isPending = repStatus?.statusKey === 'pendiente';
          const isUpToDate = repStatus?.statusKey === 'al_dia';
          const isNonWorking = repStatus?.statusKey === 'no_laborable';
          const isSellerOpen = expandedSellerRecords === seller.id;

          let cardBg = 'bg-white border-slate-200';
          if (showDayHighlight) {
            if (isZeroSales) cardBg = 'bg-rose-50/30 border-rose-200';
            else if (isPending) cardBg = 'bg-amber-50/30 border-amber-200';
            else if (isUpToDate) cardBg = 'bg-emerald-50/20 border-emerald-200';
          } else {
            if (sRevenue >= seller.monthlyTarget) cardBg = 'bg-emerald-50/20 border-emerald-200';
            else if (sDeals === 0) cardBg = 'bg-slate-50/60 border-slate-200';
          }

          const expandableLogs = showDayHighlight ? sellerTodayLogs : sClosedLogs;
          const expandableTotal = showDayHighlight ? todaySellerTotal : sRevenue;

          return (
            <div
              key={seller.id}
              onClick={() => onSelectSeller(seller.id)}
              className={`p-5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between h-full ${cardBg} ${
                isSelected
                  ? 'border-indigo-600 ring-2 ring-indigo-500/20 shadow-md'
                  : 'hover:border-slate-300 hover:shadow-md'
              }`}
            >
              <div>
                {/* Encabezado del Asesor: Avatar, Nombre, Empresa y Estatus */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div 
                      className="relative group/avatar shrink-0 cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onOpenAvatarModal) onOpenAvatarModal(seller.id);
                      }}
                      title={`Clic para cambiar foto de ${seller.name}`}
                    >
                      <img
                        src={seller.avatar}
                        alt={seller.name}
                        referrerPolicy="no-referrer"
                        className="w-13 h-13 rounded-xl object-cover border-2 border-indigo-200 group-hover/avatar:border-indigo-600 transition-all shadow-2xs"
                        onLoad={(e) => {
                          (e.target as HTMLElement).style.display = '';
                        }}
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                      <div className="absolute inset-0 bg-slate-950/50 rounded-xl opacity-0 group-hover/avatar:opacity-100 flex items-center justify-center transition-opacity text-white">
                        <Camera className="w-5 h-5 drop-shadow" />
                      </div>
                      <div className="absolute -bottom-1 -right-1 p-1 rounded-full bg-indigo-600 text-white shadow-md">
                        <Camera className="w-2.5 h-2.5" />
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-sm font-bold text-slate-900">{seller.name}</h3>
                        <span className={`text-[11px] font-bold px-1.5 py-0.2 rounded-md border ${
                          seller.dealerCompany === 'Surmotor' 
                            ? 'bg-blue-50 text-blue-700 border-blue-200' 
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}>
                          {seller.dealerCompany}
                        </span>
                      </div>
                      {onOpenAvatarModal && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenAvatarModal(seller.id);
                          }}
                          className="mt-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 hover:underline cursor-pointer"
                        >
                          <Camera className="w-3 h-3" />
                          <span>Cambiar foto</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Estatus: Día evaluado (actual o seleccionado) vs Resumen Cerrado (Mes histórico) */}
                  {showDayHighlight ? (
                    isUpToDate ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedSellerRecords(isSellerOpen ? null : seller.id);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border shrink-0 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border-emerald-300 shadow-2xs cursor-pointer transition-all hover:scale-105"
                        title="Estatus Al Día: Clic para desplegar las aprobaciones del día"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Al día</span>
                        <ChevronDown className={`w-3 h-3 transition-transform ${isSellerOpen ? 'rotate-180' : ''}`} />
                      </button>
                    ) : isNonWorking ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full border shrink-0 bg-slate-100 text-slate-700 border-slate-300">
                        <Calendar className="w-3.5 h-3.5 text-slate-500" />
                        <span>{repStatus?.statusLabel}</span>
                      </span>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full border shrink-0 ${
                          isZeroSales
                            ? 'bg-rose-100 text-rose-800 border-rose-300'
                            : 'bg-amber-100 text-amber-800 border-amber-300'
                        }`}
                      >
                        {isZeroSales ? (
                          <>
                            <XCircle className="w-3.5 h-3.5 text-rose-600" />
                            <span>Cero ventas</span>
                          </>
                        ) : (
                          <>
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                            <span>Pendiente</span>
                          </>
                        )}
                      </span>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpandedSellerRecords(isSellerOpen ? null : seller.id);
                      }}
                      className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border shrink-0 shadow-2xs cursor-pointer transition-all hover:scale-105 ${
                        sRevenue >= seller.monthlyTarget
                          ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border-emerald-300'
                          : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200'
                      }`}
                      title={`Clic para ver aprobaciones de ${periodLabel}`}
                    >
                      {sRevenue >= seller.monthlyTarget ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                      )}
                      <span>{sRevenue >= seller.monthlyTarget ? 'Meta Cumplida' : `${sPercent}% Meta`}</span>
                      <ChevronDown className={`w-3 h-3 transition-transform ${isSellerOpen ? 'rotate-180' : ''}`} />
                    </button>
                  )}
                </div>

                {/* BLOQUE DESTACADO: Día (si mes actual o día específico) vs Resumen Exclusivo del Periodo (si histórico) */}
                {showDayHighlight ? (
                  <div className="mt-4 p-3 rounded-xl bg-white/90 border border-slate-200 shadow-2xs grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[11px] text-slate-500 font-semibold uppercase tracking-wider block">
                        {isDayFilter ? 'Venta del Día' : 'Venta Hoy'}
                      </span>
                      <span className="font-mono font-black text-slate-900 text-sm mt-0.5 block">
                        ${todaySellerTotal.toLocaleString('es-ES')} <span className="text-xs font-sans font-normal text-slate-500">USD</span>
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-[11px] text-slate-500 font-semibold uppercase tracking-wider block">
                        {isDayFilter ? 'Actividades Día' : 'Actividades Hoy'}
                      </span>
                      <span className="font-mono font-bold text-slate-700 text-sm mt-0.5 block">
                        {sellerActivitiesToday} {sellerActivitiesToday === 1 ? 'registro' : 'registros'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 p-3 rounded-xl bg-indigo-50/50 border border-indigo-100 shadow-2xs grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[11px] text-indigo-700 font-semibold uppercase tracking-wider block">
                        Cierres ({isAllMonths ? 'Histórico' : periodLabel.split(' ')[0]})
                      </span>
                      <span className="font-mono font-black text-slate-900 text-sm mt-0.5 block">
                        {sDeals} <span className="text-xs font-sans font-normal text-slate-500">{sDeals === 1 ? 'operación' : 'operaciones'}</span>
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-[11px] text-indigo-700 font-semibold uppercase tracking-wider block">
                        Ticket Promedio
                      </span>
                      <span className="font-mono font-bold text-slate-800 text-sm mt-0.5 block">
                        ${sAvgTicket.toLocaleString('es-ES')} <span className="text-xs font-sans font-normal text-slate-500">USD</span>
                      </span>
                    </div>
                  </div>
                )}

                {/* BLOQUE DESEMPEÑO DEL PERIODO SELECCIONADO */}
                <div className="mt-3.5 space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">
                      {isDayFilter ? `Ventas (${selectedDate}):` : isCurrentSelectedMonth ? 'Ventas Totales:' : `Ventas (${periodLabel}):`}
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      ${sRevenue.toLocaleString('es-ES')} USD
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Meta Mensual:</span>
                    <span className="font-mono text-slate-700">
                      ${seller.monthlyTarget.toLocaleString('es-ES')} USD
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Comisión Estimada:</span>
                    <span className="font-mono font-semibold text-emerald-600">
                      ${sCommissions.toLocaleString('es-ES')} USD
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Cierres Logrados:</span>
                    <span className="font-mono text-slate-700">{sDeals} operaciones</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Sales Velocity:</span>
                    <span className="font-mono font-semibold text-amber-600">
                      {(sDeals / periodWorkHours).toFixed(2)} ventas/hr
                    </span>
                  </div>
                </div>

                {/* Barra de progreso de la cuota mensual */}
                <div className="mt-3">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-500">Progreso a la meta:</span>
                    <span className="font-mono font-bold text-slate-900">{sPercent}%</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                    <div
                      className={`h-2 rounded-full transition-all duration-500 ${
                        sPercent >= 70 ? 'bg-emerald-500' : sPercent >= 40 ? 'bg-indigo-500' : 'bg-amber-500'
                      }`}
                      style={{ width: `${sPercent}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* BOTONES DE ACCIÓN INTEGRADOS */}
              <div className="mt-4 pt-3.5 border-t border-slate-200/80 space-y-2">
                {showDayHighlight && (
                  <div className="flex items-center gap-2">
                    {/* Botón Alerta WhatsApp para el asesor */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSendWhatsAppAlert(seller, todaySellerTotal, Boolean(isUpToDate));
                      }}
                      className={`flex-1 py-1.5 px-2.5 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs ${
                        isPending
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : isZeroSales
                          ? 'bg-rose-600 hover:bg-rose-700 text-white'
                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300'
                      }`}
                      title={`Enviar recordatorio WhatsApp a ${seller.name} (${seller.whatsappNumber})`}
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Alerta WhatsApp</span>
                    </button>

                    {/* Botón Registrar Venta */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenLogModal(seller.id);
                      }}
                      className="py-1.5 px-3 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer shadow-2xs"
                    >
                      <span>+ Registrar</span>
                    </button>
                  </div>
                )}

                {/* Botón secundario para desplegar aprobaciones del día (actual o elegido) o del mes (histórico) */}
                {expandableLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedSellerRecords(isSellerOpen ? null : seller.id);
                    }}
                    className="w-full text-center text-xs text-indigo-700 hover:text-indigo-900 font-semibold py-1.5 bg-indigo-50/70 hover:bg-indigo-100 rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      {isSellerOpen
                        ? 'Ocultar aprobaciones'
                        : showDayHighlight
                        ? `Ver aprobaciones ${isDayFilter ? `del ${targetDateStr}` : 'de hoy'} (${expandableLogs.length})`
                        : `Ver aprobaciones de ${periodLabel} (${expandableLogs.length})`}
                    </span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isSellerOpen ? 'rotate-180' : ''}`} />
                  </button>
                )}

                {/* Despliegue de aprobaciones registradas en el día (actual/elegido) o mes (histórico) */}
                {isSellerOpen && (
                  <div 
                    onClick={(e) => e.stopPropagation()} 
                    className="mt-2.5 pt-2.5 border-t border-emerald-200 text-xs space-y-2 animate-fadeIn bg-emerald-50/50 -mx-4 -mb-4 p-3.5 rounded-b-xl border"
                  >
                    <div className="text-[11px] font-bold text-emerald-950 uppercase tracking-wider flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>
                          {showDayHighlight
                            ? `Aprobaciones del Día (${targetDateStr})`
                            : `Aprobaciones de ${periodLabel}`}
                        </span>
                      </span>
                      <span className="text-emerald-800 font-mono font-bold text-xs bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300 shrink-0">
                        Total: ${expandableTotal.toLocaleString('es-ES')} USD
                      </span>
                    </div>

                    {expandableLogs.length === 0 ? (
                      <p className="text-xs text-slate-500 italic py-2 bg-white rounded p-2 text-center border border-slate-200">
                        {showDayHighlight
                          ? `Sin aprobaciones registradas el ${targetDateStr}.`
                          : `Sin aprobaciones registradas en ${periodLabel}.`}
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {expandableLogs.map((log) => (
                          <div 
                            key={log.id} 
                            className="p-2.5 bg-white rounded-lg border border-emerald-200 text-xs shadow-2xs hover:border-emerald-300 transition-colors"
                          >
                            <div className="flex items-center justify-between gap-1.5 mb-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-mono text-slate-600 font-bold bg-slate-100 px-1.5 py-0.2 rounded text-[11px] shrink-0">
                                  {showDayHighlight ? log.time : `${log.date} · ${log.time}`}
                                </span>
                                <span className="font-bold text-slate-900 truncate">
                                  {log.clientCompany || log.clientName}
                                </span>
                              </div>
                              <span className="font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded shrink-0">
                                +${log.amount.toLocaleString('es-ES')} USD
                              </span>
                            </div>

                            <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2">
                              <span className="truncate italic">
                                {log.notes || 'Cotización aprobada.'}
                              </span>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-emerald-700 font-semibold">
                                  ✓ Aprobada
                                </span>
                                {onDeleteApproval && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onDeleteApproval(log);
                                    }}
                                    className="p-1 rounded-md text-rose-600 hover:text-rose-800 hover:bg-rose-50 border border-rose-200/80 transition-colors cursor-pointer"
                                    title="Eliminar aprobación (Solo supervisor)"
                                    aria-label="Eliminar aprobación"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

            </div>
          );
        })}
      </div>
    </div>
  );
});

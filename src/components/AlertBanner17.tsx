import React, { useState } from 'react';
import { 
  AlertTriangle, 
  Calendar,
  CheckCircle2, 
  ChevronDown,
  Clock, 
  ExternalLink, 
  Play, 
  Send, 
  Settings, 
  ShieldAlert, 
  Sparkles, 
  UserX,
  XCircle 
} from 'lucide-react';
import { Seller, DailyProductionLog, WhatsAppAlertConfig, CompanyFilter } from '../types';
import { 
  getRepStatusToday, 
  generateWhatsAppReminderMessage, 
  getWhatsAppDirectUrl,
  playAlertSound,
  isBusinessDay,
  getEcuadorDateTime 
} from '../utils/whatsapp';

interface AlertBanner17Props {
  sellers: Seller[];
  logs: DailyProductionLog[];
  config: WhatsAppAlertConfig;
  selectedCompany?: CompanyFilter;
  onOpenAlertModal: () => void;
  onOpenLogModal: (sellerId?: string) => void;
  onTriggerSimulation: () => void;
}

export const AlertBanner17: React.FC<AlertBanner17Props> = React.memo(({
  sellers,
  logs,
  config,
  selectedCompany = 'all',
  onOpenAlertModal,
  onOpenLogModal,
  onTriggerSimulation,
}) => {
  const [simulatePost17, setSimulatePost17] = useState(false);
  const [expandedAlertSeller, setExpandedAlertSeller] = useState<string | null>(null);
  const ecNow = getEcuadorDateTime();
  const isWorkday = ecNow.isWorkday;
  const today = ecNow.dateStr;

  const displaySellers = sellers.filter((s) => {
    if (!selectedCompany || selectedCompany === 'all') return true;
    const co = s.dealerCompany || (s.id === 'rodolfo' ? 'Lanzoty' : 'Surmotor');
    return co === selectedCompany;
  });

  const effectiveEcuadorTime = simulatePost17 
    ? { ...ecNow, hours: 17, minutes: 5, totalMinutes: 17 * 60 + 5, timeStr: '17:05' }
    : ecNow;
  const statuses = displaySellers.map((seller) => getRepStatusToday(seller, logs, today, effectiveEcuadorTime));
  const pendingReps = statuses.filter((s) => !s.hasReportedToday);
  const reportedReps = statuses.filter((s) => s.hasReportedToday);

  const handleSendSingleAlert = (item: typeof statuses[0]) => {
    const msg = generateWhatsAppReminderMessage(
      item.seller,
      config,
      item.totalSalesToday,
      item.hasReportedToday
    );
    const url = getWhatsAppDirectUrl(item.seller.whatsappNumber, msg);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleSimulateClick = () => {
    playAlertSound();
    onTriggerSimulation();
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs mb-6">
      {/* Top Header of the Banner */}
      <div className="bg-slate-900 text-white px-4 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold tracking-tight text-white">
                Control de Cierre 17:00 & Alertas WhatsApp
              </h2>
              <span className={`text-2xs font-semibold px-2 py-0.5 rounded-full border ${
                isWorkday 
                  ? 'bg-emerald-950 text-emerald-300 border-emerald-800' 
                  : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}>
                {isWorkday ? '📅 Lunes a Viernes (Día Hábil)' : '📅 Fin de semana (Corte Lun - Vie)'}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Monitoreo en tiempo real del equipo de 3 vendedores antes del cierre de jornada.
            </p>
          </div>
        </div>

        {/* Quick action buttons */}
        <div className="flex items-center gap-2">
          {/* Botón para alternar y visualizar en vivo el cambio a las 17:01 "Cero ventas" */}
          <button
            onClick={() => setSimulatePost17(!simulatePost17)}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer border ${
              simulatePost17
                ? 'bg-rose-500 hover:bg-rose-600 text-white border-rose-400 shadow-md ring-2 ring-rose-300'
                : 'bg-indigo-950 hover:bg-indigo-900 text-indigo-200 border-indigo-700/60'
            }`}
            title="Haz clic para comprobar cómo cambia el estatus a 'Cero ventas' después de las 17:01"
          >
            <Clock className="w-3.5 h-3.5 text-cyan-300" />
            <span>{simulatePost17 ? 'Simulando: 17:01 ("Cero ventas" visible)' : 'Probar Estatus 17:01 ("Cero ventas")'}</span>
          </button>

          <button
            onClick={handleSimulateClick}
            className="px-3 py-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
            title="Probar sonido y aviso de cierre de las 17:00"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Simular Alarma 17:00</span>
          </button>

          <button
            onClick={onOpenAlertModal}
            className="px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Configurar mensajes y destinatarios"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Ajustes WA</span>
          </button>
        </div>
      </div>

      {/* Main Rep Compliance Status Grid (Semáforo 17:00) */}
      <div className="p-4 sm:p-6 bg-slate-50/50">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {statuses.map((item) => {
            const isZeroSales = item.statusKey === 'cero_ventas';
            const isPending = item.statusKey === 'pendiente';
            const isUpToDate = item.statusKey === 'al_dia';
            const isNonWorking = item.statusKey === 'no_laborable';

            let cardBg = 'bg-white border-slate-200';
            if (isZeroSales) cardBg = 'bg-rose-50/60 border-rose-200';
            else if (isPending) cardBg = 'bg-amber-50/50 border-amber-200';
            else if (isNonWorking) cardBg = 'bg-slate-50 border-slate-200 opacity-90';

            return (
              <div
                key={item.seller.id}
                className={`rounded-xl p-4 border transition-all ${cardBg}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={item.seller.avatar}
                      alt={item.seller.name}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-lg object-cover border border-slate-200 shadow-2xs"
                      onLoad={(e) => {
                        (e.target as HTMLElement).style.display = '';
                      }}
                      onError={(e) => {
                        // Fallback in case of image load delay
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        {item.seller.name}
                      </h3>
                      <span className={`text-3xs font-bold px-1.5 py-0.2 rounded-full border ${
                        item.seller.dealerCompany === 'Surmotor'
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}>
                        {item.seller.dealerCompany}
                      </span>
                    </div>
                  </div>

                  {/* Status Indicator */}
                  {isUpToDate ? (
                    <button
                      type="button"
                      onClick={() => setExpandedAlertSeller(expandedAlertSeller === item.seller.id ? null : item.seller.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full border bg-emerald-100/90 hover:bg-emerald-200 text-emerald-900 border-emerald-300 shadow-2xs transition-all hover:scale-105 cursor-pointer"
                      title="Estatus Al Día: Clic para desplegar aprobaciones del día"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Al día</span>
                      <ChevronDown className={`w-3 h-3 transition-transform ${expandedAlertSeller === item.seller.id ? 'rotate-180' : ''}`} />
                    </button>
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full border ${
                        isZeroSales
                          ? 'bg-rose-100/80 text-rose-800 border-rose-300'
                          : isPending
                          ? 'bg-amber-100/80 text-amber-800 border-amber-300'
                          : 'bg-slate-200 text-slate-700 border-slate-300'
                      }`}
                    >
                      {isZeroSales ? (
                        <>
                          <XCircle className="w-3.5 h-3.5 text-rose-600" />
                          <span>Cero ventas</span>
                        </>
                      ) : isPending ? (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          <span>Pendiente</span>
                        </>
                      ) : (
                        <>
                          <Calendar className="w-3.5 h-3.5 text-slate-500" />
                          <span>{item.statusLabel}</span>
                        </>
                      )}
                    </span>
                  )}
                </div>

                {/* Performance stats today */}
                <div className="mt-3.5 pt-3 border-t border-slate-200/80 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-slate-500 block">Venta hoy:</span>
                    <span className="font-mono font-bold text-slate-900 text-sm">
                      ${item.totalSalesToday.toLocaleString('es-ES')}
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="text-slate-500 block">Actividades:</span>
                    <span className="font-mono font-medium text-slate-700">
                      {item.totalActivitiesToday} registradas
                    </span>
                  </div>
                </div>

                {/* Actions per rep */}
                <div className="mt-3 pt-2 flex items-center gap-2">
                  {isPending ? (
                    <>
                      <button
                        onClick={() => handleSendSingleAlert(item)}
                        className="flex-1 py-1.5 px-2.5 text-xs font-medium text-emerald-800 bg-emerald-100 hover:bg-emerald-200 rounded-lg transition-colors flex items-center justify-center gap-1.5"
                      >
                        <Send className="w-3 h-3 text-emerald-700" />
                        <span>Alerta WhatsApp</span>
                      </button>
                      <button
                        onClick={() => onOpenLogModal(item.seller.id)}
                        className="py-1.5 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors"
                      >
                        + Registrar
                      </button>
                    </>
                  ) : (
                    <div className="w-full space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-500 gap-2">
                        {isUpToDate ? (
                          <button
                            type="button"
                            onClick={() => setExpandedAlertSeller(expandedAlertSeller === item.seller.id ? null : item.seller.id)}
                            className="text-emerald-900 hover:text-emerald-950 font-bold flex items-center gap-1.5 cursor-pointer text-2xs bg-emerald-100/90 hover:bg-emerald-200 border border-emerald-300 px-2 py-1 rounded-md transition-colors"
                          >
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>Desplegar Aprobaciones ({item.logsToday.length})</span>
                            <ChevronDown className={`w-3 h-3 transition-transform ${expandedAlertSeller === item.seller.id ? 'rotate-180' : ''}`} />
                          </button>
                        ) : (
                          <span>Último reporte: {item.lastLogTime || 'Hoy'}</span>
                        )}

                        <button
                          onClick={() => onOpenLogModal(item.seller.id)}
                          className="text-indigo-600 hover:text-indigo-800 font-semibold text-2xs"
                        >
                          + Otra venta
                        </button>
                      </div>

                      {/* Despliegue de aprobaciones registradas en el día */}
                      {isUpToDate && expandedAlertSeller === item.seller.id && (
                        <div className="p-2.5 bg-white rounded-lg border border-emerald-200 text-2xs space-y-1.5 shadow-2xs animate-fadeIn">
                          <div className="font-bold text-emerald-950 flex items-center justify-between text-3xs uppercase tracking-wider">
                            <span>Aprobaciones de hoy ({today})</span>
                            <span className="font-mono text-emerald-700 font-bold">${item.totalSalesToday.toLocaleString('es-ES')} USD</span>
                          </div>
                          {item.logsToday.map((log) => (
                            <div key={log.id} className="p-1.5 bg-slate-50 rounded border border-slate-200 flex items-center justify-between gap-1 text-3xs">
                              <span className="font-mono text-slate-500 font-semibold">{log.time}</span>
                              <span className="font-bold text-slate-800 truncate">{log.clientCompany || log.clientName}</span>
                              <span className="font-mono font-bold text-emerald-700 shrink-0">+${log.amount.toLocaleString('es-ES')}</span>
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

        {/* Global Summary Note */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 bg-white p-3 rounded-lg border border-slate-200">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>
              <strong>{reportedReps.length} de 3 vendedores</strong> han registrado su producción de hoy.
            </span>
            {pendingReps.length > 0 && (
              <span className="text-amber-700 font-medium">
                ({pendingReps.length} pendiente{pendingReps.length > 1 ? 's' : ''} de alerta 17:00)
              </span>
            )}
          </div>

          {pendingReps.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-slate-400 hidden sm:inline">Disparar WhatsApp individual o grupal:</span>
              <button
                onClick={() => {
                  pendingReps.forEach((p) => {
                    handleSendSingleAlert(p);
                  });
                }}
                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-medium text-xs flex items-center gap-1 transition-colors"
              >
                <Send className="w-3 h-3" />
                <span>Notificar a todos los pendientes ({pendingReps.length})</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

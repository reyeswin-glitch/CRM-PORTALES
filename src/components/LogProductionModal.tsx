import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Ban,
  Building2, 
  Calendar, 
  Check, 
  CheckCircle2, 
  ChevronDown, 
  Clock, 
  DollarSign, 
  FileCheck2, 
  FileSpreadsheet, 
  Lock, 
  ShieldAlert,
  Sparkles, 
  User, 
  X 
} from 'lucide-react';
import { Seller, Client, DailyProductionLog, CalendarEvent, ActivityType, SellerId } from '../types';
import { getEcuadorDateString, getEcuadorTimeString } from '../utils/whatsapp';
import { resolveClientPhoto } from '../utils/clientLogos';
import { getClientBlockInfo, isClientBlocked } from '../utils/clientBlock';
import { BlockedClientAlertModal } from './BlockedClientModal';

interface LogProductionModalProps {
  sellers: Seller[];
  clients: Client[];
  logs?: DailyProductionLog[];
  initialSellerId?: string;
  initialClientId?: string;
  preAuthorizedBlockedClientId?: string;
  isOpen: boolean;
  onClose: () => void;
  onSaveProduction: (log: DailyProductionLog, calendarEvent?: CalendarEvent) => Promise<boolean | void> | boolean | void;
}

export const LogProductionModal: React.FC<LogProductionModalProps> = ({
  sellers,
  clients,
  logs = [],
  initialSellerId,
  initialClientId,
  preAuthorizedBlockedClientId,
  isOpen,
  onClose,
  onSaveProduction,
}) => {
  const today = getEcuadorDateString();
  const currentTime = getEcuadorTimeString();

  const getFirstActiveClientId = () => clients.find((c) => !isClientBlocked(c))?.id || '';

  const [sellerId, setSellerId] = useState<SellerId>(
    (initialSellerId as SellerId) || (sellers[0]?.id || 'jorge')
  );
  const [clientId, setClientId] = useState<string>(() => {
    if (initialClientId) {
      const target = clients.find((c) => c.id === initialClientId);
      if (target && (!isClientBlocked(target) || initialClientId === preAuthorizedBlockedClientId)) {
        return initialClientId;
      }
    }
    return getFirstActiveClientId();
  });
  const [authorizedBlockedIds, setAuthorizedBlockedIds] = useState<string[]>(() =>
    preAuthorizedBlockedClientId ? [preAuthorizedBlockedClientId] : []
  );
  const [pendingBlockedClient, setPendingBlockedClient] = useState<Client | null>(null);
  const [clientError, setClientError] = useState('');
  const [activityType, setActivityType] = useState<ActivityType>('cotizacion_aprobada');
  const [amount, setAmount] = useState<number>(3500);
  const [notes, setNotes] = useState('');
  const [showTodayRecords, setShowTodayRecords] = useState(true);

  // Sync state when modal is opened or initial props change
  useEffect(() => {
    if (isOpen) {
      const nextAuthorized = preAuthorizedBlockedClientId ? [preAuthorizedBlockedClientId] : [];
      setAuthorizedBlockedIds(nextAuthorized);
      setPendingBlockedClient(null);
      setClientError('');

      if (initialSellerId) {
        setSellerId(initialSellerId as SellerId);
      }
      if (initialClientId) {
        const target = clients.find((c) => c.id === initialClientId);
        if (target && isClientBlocked(target) && !nextAuthorized.includes(target.id)) {
          setClientId(clients.find((c) => !isClientBlocked(c))?.id || '');
          setPendingBlockedClient(target);
        } else {
          setClientId(initialClientId);
        }
      } else {
        setClientId((prev) => {
          const current = clients.find((c) => c.id === prev);
          if (current && !isClientBlocked(current)) return prev;
          return clients.find((c) => !isClientBlocked(c))?.id || '';
        });
      }
    }
  }, [isOpen, initialSellerId, initialClientId, preAuthorizedBlockedClientId]);

  const selectedSeller = sellers.find((s) => s.id === sellerId);
  const selectedClient = clients.find((c) => c.id === clientId);
  const isSelectedClientBlocked = Boolean(selectedClient && isClientBlocked(selectedClient));
  const selectedClientBlockInfo = selectedClient ? getClientBlockInfo(selectedClient) : null;

  const handleClientChange = (nextClientId: string) => {
    if (!nextClientId) {
      setClientId('');
      setClientError('');
      return;
    }
    const target = clients.find((c) => c.id === nextClientId);
    if (target && isClientBlocked(target) && !authorizedBlockedIds.includes(target.id)) {
      setPendingBlockedClient(target);
      return;
    }
    setClientError('');
    setClientId(nextClientId);
  };

  // Filter all records registered by this specific advisor today
  const sellerLogsToday = logs.filter(
    (l) => l.sellerId === sellerId && l.date === today
  );
  const todaySalesTotal = sellerLogsToday.reduce((sum, l) => sum + (l.amount || 0), 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setClientError('');

    if (!selectedClient) {
      setClientError('Selecciona una compañía aseguradora activa para registrar la venta.');
      return;
    }

    if (isClientBlocked(selectedClient) && !authorizedBlockedIds.includes(selectedClient.id)) {
      setPendingBlockedClient(selectedClient);
      return;
    }

    const clientCompany = selectedClient.company || selectedClient.name || 'Compañía';

    const newLog: DailyProductionLog = {
      id: `log-${Date.now().toString().slice(-6)}`,
      date: today,
      time: currentTime,
      sellerId,
      clientId,
      clientName: clientCompany,
      clientCompany,
      activityType: 'cotizacion_aprobada',
      amount: Math.round(Number(amount)) || 0,
      productService: 'Cotización Aprobada',
      outcome: 'exitoso',
      notes,
      syncedToCalendar: false,
      registeredAt: new Date().toISOString(),
    };

    const saved = await onSaveProduction(newLog, undefined);
    if (saved === false) return;
    onClose();
  };

  return (
    <>
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          {/* Backdrop with fade in/out */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', damping: 26, stiffness: 360, duration: 0.25 }}
            className="relative bg-white rounded-2xl max-w-2xl w-full p-5 sm:p-6 border border-slate-200 shadow-2xl my-6 max-h-[92vh] flex flex-col z-10"
            onClick={(e) => e.stopPropagation()}
          >
        
        {/* Header */}
        <div className="flex items-start justify-between pb-3.5 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <span>Registrar Venta & Aprobación Diaria</span>
                <span className="text-3xs bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full border border-emerald-200">
                  Cierre 17:00
                </span>
              </h3>
              <p className="text-xs text-slate-500">
                Registro inmutable de cotizaciones aprobadas con aseguradoras y control de jornada.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            title="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="overflow-y-auto pr-1 space-y-4 my-3 flex-1 text-xs">
          
          {/* SECCIÓN DESPLEGABLE: TODOS LOS REGISTROS QUE REALIZÓ EL ASESOR EN EL DÍA */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {selectedSeller?.avatar && (
                  <img
                    src={selectedSeller.avatar}
                    alt={selectedSeller.name}
                    className="w-7 h-7 rounded-full object-cover border border-white shadow-2xs shrink-0"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 text-xs truncate">
                      Registros de hoy: {selectedSeller?.name}
                    </span>
                    <span className="text-3xs bg-indigo-100 text-indigo-700 font-mono px-1.5 py-0.2 rounded font-semibold">
                      {today}
                    </span>
                  </div>
                  <div className="text-2xs text-slate-500 font-medium">
                    {sellerLogsToday.length === 0
                      ? 'Sin registros previos en la jornada de hoy'
                      : `${sellerLogsToday.length} registro(s) hoy · Total: $${todaySalesTotal.toLocaleString('es-ES')} USD`}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowTodayRecords(!showTodayRecords)}
                className="inline-flex items-center gap-1 text-2xs font-bold text-indigo-600 hover:text-indigo-800 bg-white border border-slate-200 px-2.5 py-1 rounded-lg shadow-2xs cursor-pointer hover:bg-slate-50 transition-colors shrink-0"
              >
                <span>{showTodayRecords ? 'Ocultar' : 'Desplegar'} ({sellerLogsToday.length})</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showTodayRecords ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {/* Despliegue de los registros del asesor en el día */}
            {showTodayRecords && (
              <div className="mt-3 pt-3 border-t border-slate-200/80">
                {sellerLogsToday.length === 0 ? (
                  <div className="bg-white/80 border border-dashed border-slate-300 rounded-lg p-3 text-center text-slate-500 text-2xs">
                    <Clock className="w-4 h-4 text-slate-400 mx-auto mb-1" />
                    <p className="font-semibold text-slate-700">Aún no hay ventas registradas hoy para este asesor</p>
                    <p className="text-3xs text-slate-400 mt-0.5">
                      Completa el formulario inferior para asentar el primer registro del día (Estatus actual: Pendiente).
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {sellerLogsToday.map((log) => (
                      <div
                        key={log.id}
                        className="bg-white rounded-lg p-2.5 border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:border-indigo-200 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded">
                              {log.time}
                            </span>
                            <span className="font-bold text-slate-900 text-xs truncate">
                              {log.clientCompany || log.clientName}
                            </span>
                            <span className="text-3xs bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.2 rounded font-semibold">
                              Cotización Aprobada
                            </span>
                          </div>
                          {log.notes && (
                            <p className="text-2xs text-slate-500 mt-1 line-clamp-1 italic">
                              &quot;{log.notes}&quot;
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                          <span className="font-mono font-bold text-xs text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            +${log.amount.toLocaleString('es-ES')} USD
                          </span>
                          <span className="text-3xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded flex items-center gap-0.5" title="Registro asentado">
                            <Lock className="w-2.5 h-2.5" />
                            <span>Inmutable</span>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Formulario de Registro */}
          <form id="production-form" onSubmit={handleSubmit} className="space-y-3.5">
            
            {/* Seller & Client Selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Asesor / Vendedor *</span>
                </label>
                <select
                  value={sellerId}
                  onChange={(e) => setSellerId(e.target.value as SellerId)}
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                >
                  {sellers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.dealerCompany})
                    </option>
                  ))}
                </select>
                <span className="text-3xs text-slate-400 mt-0.5 block">
                  Al cambiar de asesor, se desplegarán sus registros del día arriba.
                </span>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Compañía Aseguradora *</span>
                </label>
                <div className="flex items-center gap-2.5">
                  {selectedClient && (
                    <div className={`relative w-12 h-10 rounded-lg bg-white border p-0.5 flex items-center justify-center shrink-0 shadow-2xs ${isSelectedClientBlocked ? 'border-rose-300' : 'border-slate-300'}`}>
                      <img
                        src={selectedClient.photo || resolveClientPhoto(selectedClient)}
                        alt={selectedClient.name || selectedClient.company}
                        className={`max-w-full max-h-full object-contain ${isSelectedClientBlocked ? 'grayscale opacity-70' : ''}`}
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                      {isSelectedClientBlocked && (
                        <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-xs" title="Cliente bloqueado">
                          <Ban className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>
                  )}
                  <select
                    value={clientId}
                    onChange={(e) => handleClientChange(e.target.value)}
                    required
                    className={`w-full min-h-[40px] p-2 border rounded-lg font-semibold focus:bg-white focus:ring-2 focus:outline-hidden ${
                      isSelectedClientBlocked
                        ? 'bg-rose-50 border-rose-300 text-rose-900 focus:ring-rose-400'
                        : 'bg-slate-50 border-slate-300 text-slate-800 focus:ring-indigo-500'
                    }`}
                  >
                    {!clientId && (
                      <option value="">— Seleccionar cliente activo —</option>
                    )}
                    {clients.map((c) => {
                      const blocked = isClientBlocked(c);
                      return (
                        <option key={c.id} value={c.id}>
                          {blocked ? '🔒 [BLOQUEADO] ' : ''}{c.name || c.company}
                        </option>
                      );
                    })}
                  </select>
                </div>
                {isSelectedClientBlocked && selectedClientBlockInfo && (
                  <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] flex items-start gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>Cliente bloqueado</strong> · Operación autorizada por Administrador.
                      {selectedClientBlockInfo.blockedReason ? ` Motivo: ${selectedClientBlockInfo.blockedReason}` : ''}
                    </span>
                  </div>
                )}
                {clientError && (
                  <p className="mt-1 text-[11px] font-semibold text-rose-600">{clientError}</p>
                )}
                <span className="text-[10px] text-slate-400 mt-0.5 block">
                  Aseguradora con la cual se concretó la cotización o póliza.
                </span>
              </div>
            </div>

            {/* Tipo de Producción & Monto */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Tipo de Producción / Aprobación *
                </label>
                <input
                  type="text"
                  readOnly
                  value="Cotización Aprobada"
                  className="w-full p-2 bg-slate-100 border border-slate-300 rounded-lg font-bold text-slate-900 cursor-not-allowed select-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Monto de la Aprobación ($ USD) *
                </label>
                <div className="relative">
                  <DollarSign className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    required
                    value={amount === 0 ? '' : amount}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '') {
                        setAmount(0);
                      } else {
                        const intVal = parseInt(val, 10);
                        if (!isNaN(intVal)) {
                          setAmount(intVal);
                        }
                      }
                    }}
                    onKeyDown={(e) => {
                      // Block decimal points (period, comma, e/E, +, -)
                      if (['.', ',', 'e', 'E', '+', '-'].includes(e.key)) {
                        e.preventDefault();
                      }
                    }}
                    placeholder="Ej: 3500"
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold text-slate-900 text-sm focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  />
                </div>
                <span className="text-3xs text-slate-400 mt-0.5 block">Monto total en dólares enteros</span>
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Notas y Detalles de la Aprobación con la Aseguradora *
              </label>
              <textarea
                required
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Detalla qué póliza o cotización se aprobó, requerimientos técnicos, cliente beneficiario o compromisos..."
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden text-xs"
              />
            </div>

            {/* Inmutable Sale Notice */}
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5">
              <span className="text-base select-none">🔒</span>
              <div className="text-2xs text-amber-900 leading-relaxed">
                <strong className="font-bold block text-amber-950">Registro Inmutable de Venta</strong>
                Una vez confirmada y guardada, esta venta queda asentada en el sistema de forma definitiva y <u>NO podrá ser editada ni eliminada</u>. Pasará a formar parte inmediata del reporte del día.
              </div>
            </div>

          </form>
        </div>

        {/* Action Buttons */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between shrink-0">
          <span className="text-2xs text-slate-400 hidden sm:inline">
            Cierre oficial de ventas de las 17:00 hrs
          </span>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="production-form"
              className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <Check className="w-4 h-4" />
              <span>Confirmar y Guardar Aprobación</span>
            </button>
          </div>
        </div>

        </motion.div>
      </div>
    )}
  </AnimatePresence>
    <BlockedClientAlertModal
      client={pendingBlockedClient}
      operationLabel="registrar una venta / cotización aprobada"
      onCancel={() => setPendingBlockedClient(null)}
      onAuthorizeAdmin={() => {
        if (pendingBlockedClient) {
          setAuthorizedBlockedIds((prev) =>
            prev.includes(pendingBlockedClient.id) ? prev : [...prev, pendingBlockedClient.id]
          );
          setClientId(pendingBlockedClient.id);
          setClientError('');
        }
        setPendingBlockedClient(null);
      }}
    />
    </>
);
};
